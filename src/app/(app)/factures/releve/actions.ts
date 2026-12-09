'use server'

import { revalidatePath } from 'next/cache'
import { estDate, joursEntre } from '@/lib/calculs'
import { estIdentifiant, listerClients, listerFactures, listerPaiements } from '@/lib/donnees'
import { listerComptes } from '@/lib/donnees-tresorerie'
import { CATEGORIES, categoriser, estRemuneration, lireEntree, lireReleve, type Categorie } from '@/lib/releve'
import { utilisateur } from '@/lib/supabase/server'

export type Entree = {
  cle: string
  date: string
  libelle: string
  reference: string
  montant: number
  mode: 'cheque' | 'virement' | 'autre'
  cheque: string
  // deja : le paiement est déjà dans Rubis ; encaisser : un chèque déjà enregistré, reçu ou déposé, apparaît sur le compte ;
  // trouve : Rubis propose une facture ; choisir : à toi de choisir.
  etat: 'deja' | 'encaisser' | 'trouve' | 'choisir'
  // Chèque déjà enregistré que cette ligne encaisse.
  paiement_id: string | null
  facture_id: string | null
  facture_numero: string | null
  client_nom: string | null
}

export type Sortie = {
  cle: string
  date: string
  libelle: string
  reference: string
  marchand: string
  montant: number
  categorie: Categorie
  deja: boolean
  // Chèque rejeté par la banque : la ligne reprend le montant d'un chèque reçu. Ce n'est pas un frais.
  rejet: { paiement_id: string; facture_id: string; facture_numero: string } | null
}

export type FactureOuverte = { id: string; numero: string; client_nom: string; reste: number }

// La rémunération versée par la banque : elle part en Sadaka, sur son montant brut (règle du 09/12/2026).
export type Sadaka = { cle: string; date: string; libelle: string; montant: number; ref: string; deja: boolean }

export type Analyse = {
  erreur?: string
  // Lu sur le relevé : le numéro du compte, sa devise, le solde final ; et le compte de Rubis qui porte ce numéro.
  numero?: string
  devise?: 'DZD' | 'USD' | 'EUR'
  solde?: number | null
  compte?: { id: string; nom: string } | null
  sadakas?: Sadaka[]
  debut?: string | null
  fin?: string | null
  entrees?: Entree[]
  sorties?: Sortie[]
  factures?: FactureOuverte[]
}

// Mots qui ne disent rien du client (« SARL », « EURL »…) : on ne les compare pas.
const VIDES = new Set(['SARL', 'EURL', 'SPA', 'SNC', 'ETS', 'GROUPE', 'SOCIETE', 'SOCIÉTÉ', 'PROMOTION', 'IMMOBILIERE', 'IMMOBILIÈRE', 'NEW', 'THE'])
const motsDe = (t: string) =>
  t
    .toUpperCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^A-Z0-9]+/)
    .filter((m) => m.length >= 3 && !VIDES.has(m))

// Lit le relevé déposé, puis rapproche chaque entrée d'argent d'une facture et range chaque sortie dans une catégorie.
// Le PDF reste en mémoire le temps de la lecture : il n'est enregistré nulle part.
export async function analyserReleve(_: Analyse, formData: FormData): Promise<Analyse> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }
  const fichier = formData.get('releve')
  if (!(fichier instanceof File) || !fichier.size) return { erreur: 'Choisis le fichier PDF de ton relevé.' }
  if (fichier.size > 5 * 1024 * 1024) return { erreur: 'Ce fichier dépasse 5 Mo.' }

  let lecture
  try {
    lecture = await lireReleve(new Uint8Array(await fichier.arrayBuffer()))
  } catch (e) {
    return { erreur: e instanceof Error && e.message.includes('relevé') ? e.message : 'Ce PDF n’a pas pu être lu. Vérifie que c’est bien le relevé téléchargé depuis ta banque.' }
  }
  if (!lecture.operations.length) return { erreur: 'Aucune opération trouvée dans ce relevé.' }

  const [factures, paiements, clients, deja, comptes] = await Promise.all([
    listerFactures(),
    // Tous les paiements : un chèque reçu avant le début du relevé peut y être encaissé.
    listerPaiements('2000-01-01', '2999-12-31'),
    listerClients(),
    supabase
      .from('depenses')
      .select('date,reference,libelle,montant')
      .gte('date', lecture.debut ?? '2000-01-01')
      .lte('date', lecture.fin ?? '2999-12-31'),
    listerComptes(),
  ])
  // Le compte : celui de Rubis qui porte le numéro lu sur le relevé.
  const compte = lecture.numero ? (comptes.find((c) => c.numero === lecture.numero || c.banque.includes(lecture.numero)) ?? null) : null
  const ref = (o: { date: string; reference: string; libelle: string; credit: number; debit: number }) => `${o.date}|${o.reference}|${o.libelle}|${(o.credit || o.debit).toFixed(2)}`
  const remunerations = lecture.operations.filter(estRemuneration)
  const dejaSadaka = new Set<string>()
  if (compte && remunerations.length) {
    const { data } = await supabase.from('mouvements').select('ref_releve').eq('de', compte.id).in('ref_releve', remunerations.map(ref))
    for (const m of (data ?? []) as { ref_releve: string }[]) dejaSadaka.add(m.ref_releve)
    // La Sadaka saisie à la main (sans ligne de relevé) couvre les rémunérations les plus anciennes, jusqu'à son total.
    const { data: main } = await supabase.from('mouvements').select('montant').eq('de', compte.id).eq('categorie', 'sadaka').is('ref_releve', null)
    let reste = Math.round(((main ?? []) as { montant: number }[]).reduce((a, m) => a + Number(m.montant), 0) * 100)
    for (const o of [...remunerations].sort((a, b) => a.date.localeCompare(b.date))) {
      const c = Math.round(o.credit * 100)
      if (dejaSadaka.has(ref(o)) || c > reste) continue
      reste -= c
      dejaSadaka.add(ref(o))
    }
  }
  const sadakas: Sadaka[] = remunerations.map((o, i) => ({ cle: `r${i}`, date: o.date, libelle: o.libelle, montant: o.credit, ref: ref(o), deja: dejaSadaka.has(ref(o)) }))

  // ---------- Entrées ----------
  const groupeDe = new Map(clients.map((c) => [c.id, c.groupe_id]))
  const ouvertes = factures.filter((f) => f.reste > 0)
  const resteParFacture = new Map(ouvertes.map((f) => [f.id, f.reste]))
  // Un relevé en devises ne paie pas de facture en DA : ses entrées ne sont pas rapprochées.
  const entrees: Entree[] = lecture.operations
    .filter((o) => o.credit > 0 && !estRemuneration(o) && lecture.devise === 'DZD')
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((o, i) => {
      const { mode, cheque, tireur } = lireEntree(o)
      const montant = Math.round(o.credit)
      const base = { cle: `e${i}`, date: o.date, libelle: o.libelle, reference: o.reference, montant, mode, cheque, paiement_id: null }
      // Chèque déjà enregistré, reçu ou déposé, qui arrive sur le compte : même numéro, ou même montant dans les deux mois.
      const enAttente = paiements.find(
        (p) =>
          p.mode === 'cheque' &&
          (p.cheque_statut === 'recu' || p.cheque_statut === 'depose') &&
          ((cheque && p.cheque_numero === cheque) || (p.montant === montant && joursEntre(p.date, o.date) >= -3 && joursEntre(p.date, o.date) <= 60)),
      )
      if (enAttente)
        return { ...base, etat: 'encaisser' as const, paiement_id: enAttente.id, facture_id: enAttente.facture_id, facture_numero: enAttente.facture_numero, client_nom: enAttente.client_nom }
      // Déjà enregistré : même numéro de chèque, ou même montant à une semaine près.
      const connu = paiements.find(
        (p) => (mode === 'cheque' && cheque && p.cheque_numero === cheque) || (p.montant === montant && Math.abs(joursEntre(p.date, o.date)) <= 7),
      )
      if (connu)
        return { ...base, etat: 'deja' as const, facture_id: connu.facture_id, facture_numero: connu.facture_numero, client_nom: connu.client_nom }

      // Facture proposée : le montant tombe juste (+2), le nom du client est sur le relevé (+3).
      const mots = new Set(motsDe(`${tireur} ${o.libelle}`))
      const notes = ouvertes
        .filter((f) => (resteParFacture.get(f.id) ?? 0) >= montant)
        .map((f) => {
          const nom = motsDe(f.client_nom).some((m) => mots.has(m)) ? 3 : 0
          return { f, note: ((resteParFacture.get(f.id) ?? 0) === montant ? 2 : 0) + nom }
        })
        .filter((x) => x.note >= 2)
        .sort((a, b) => b.note - a.note || a.f.date.localeCompare(b.f.date) || (a.f.numero ?? '').localeCompare(b.f.numero ?? ''))
      const meilleur = notes[0]
      // Plusieurs factures également possibles chez des clients différents : c'est à toi de choisir.
      const ambigu = notes.length > 1 && notes[1].note === meilleur?.note && groupeDe.get(notes[1].f.client_id) !== groupeDe.get(meilleur.f.client_id) && notes[1].f.client_id !== meilleur.f.client_id
      if (meilleur && mode !== 'autre' && !ambigu) {
        resteParFacture.set(meilleur.f.id, (resteParFacture.get(meilleur.f.id) ?? 0) - montant)
        return { ...base, etat: 'trouve' as const, facture_id: meilleur.f.id, facture_numero: meilleur.f.numero, client_nom: meilleur.f.client_nom }
      }
      return { ...base, etat: 'choisir' as const, facture_id: null, facture_numero: null, client_nom: null }
    })
    .reverse()

  // ---------- Sorties ----------
  const lues = lecture.operations.filter((o) => o.debit > 0)
  const categories = categoriser(lues)
  const enregistrees = new Set(((deja.data ?? []) as { date: string; reference: string; libelle: string; montant: number }[]).map((d) => `${d.date}|${d.reference}|${d.libelle}|${Number(d.montant).toFixed(2)}`))
  // Un chèque impayé revient au débit du compte : « REJET », « IMPAYÉ » ou « RETOUR », avec son numéro ou son montant.
  const cheques = paiements.filter((p) => p.mode === 'cheque' && p.cheque_statut !== 'rejete')
  const sorties: Sortie[] = lues.map((o, i) => {
    const montant = Math.round(o.debit * 100) / 100
    const texteSortie = `${o.libelle} ${o.reference}`.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    const rejete = /REJET|IMPAY|RETOUR/.test(texteSortie)
      ? cheques.find((p) => (p.cheque_numero && texteSortie.includes(p.cheque_numero)) || p.montant === Math.round(o.debit))
      : undefined
    return {
      rejet: rejete ? { paiement_id: rejete.id, facture_id: rejete.facture_id, facture_numero: rejete.facture_numero } : null,
      cle: `s${i}`,
      date: o.date,
      libelle: o.libelle,
      reference: o.reference,
      marchand: categories[i].marchand,
      montant,
      categorie: categories[i].categorie,
      deja: enregistrees.has(`${o.date}|${o.reference}|${o.libelle}|${montant.toFixed(2)}`),
    }
  })

  return {
    debut: lecture.debut,
    fin: lecture.fin,
    numero: lecture.numero,
    devise: lecture.devise,
    solde: lecture.solde,
    compte: compte ? { id: compte.id, nom: compte.nom } : null,
    sadakas,
    entrees,
    sorties,
    factures: ouvertes.map((f) => ({ id: f.id, numero: f.numero ?? '', client_nom: f.client_nom, reste: f.reste })),
  }
}

export type Resultat = { erreur?: string; ok?: string; paiements?: number; depenses?: number }

type Envoi = {
  encaissements?: { paiement_id?: string; date?: string }[]
  rejets?: { paiement_id?: string; date?: string }[]
  paiements?: { facture_id?: string; date?: string; montant?: number; mode?: string; cheque?: string }[]
  depenses?: { date?: string; libelle?: string; reference?: string; marchand?: string; montant?: number; categorie?: string }[]
  // Relevé : sa devise, le compte reconnu, ses rémunérations (Sadaka) et son solde final.
  devise?: string
  compte_id?: string | null
  sadakas?: { date?: string; libelle?: string; montant?: number; ref?: string }[]
  solde?: { date?: string; montant?: number } | null
}

// Enregistre ce que tu as coché : les paiements sur leurs factures, les sorties dans Mes frais.
export async function enregistrerReleve(_: Resultat, formData: FormData): Promise<Resultat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }
  let envoi: Envoi
  try {
    envoi = JSON.parse(String(formData.get('envoi') ?? '{}')) as Envoi
  } catch {
    return { erreur: 'La sélection n’a pas pu être lue. Réessaie.' }
  }

  // Paiements : chaque montant doit tenir dans le reste à payer de sa facture.
  const aPayer = (envoi.paiements ?? []).slice(0, 200)
  const factures = new Map((await listerFactures()).map((f) => [f.id, f]))
  const reste = new Map([...factures.values()].map((f) => [f.id, f.reste]))
  // Trésorerie : ce que le relevé montre est arrivé sur le compte principal.
  const principal = (await listerComptes()).find((c) => c.principal)?.id ?? null
  const lignes = []
  for (const p of aPayer) {
    const f = p.facture_id && estIdentifiant(p.facture_id) ? factures.get(p.facture_id) : undefined
    const montant = Math.round(Number(p.montant))
    if (!f || !estDate(String(p.date ?? '')) || !(montant > 0)) return { erreur: 'Un paiement coché n’a pas de facture valide. Choisis sa facture ou décoche-le.' }
    const avant = reste.get(f.id) ?? 0
    if (montant > avant) return { erreur: `Le paiement de ${montant} DA dépasse le reste à payer de la facture ${f.numero}.` }
    reste.set(f.id, avant - montant)
    const mode = p.mode === 'cheque' ? 'cheque' : 'virement'
    const solde = montant === avant
    const dejaPaye = f.total - avant > 0
    lignes.push({
      facture_id: f.id,
      date: String(p.date),
      libelle: solde ? (dejaPaye ? 'Solde' : 'Paiement') : dejaPaye ? 'Paiement partiel' : 'Acompte',
      mode,
      montant,
      timbre: 0,
      cheque_numero: mode === 'cheque' ? String(p.cheque ?? '').slice(0, 40) : '',
      cheque_banque: '',
      cheque_date: mode === 'cheque' ? String(p.date) : null,
      // Lu sur le relevé : le chèque est déjà encaissé.
      cheque_statut: mode === 'cheque' ? 'encaisse' : null,
      encaisse_date: mode === 'cheque' ? String(p.date) : null,
      compte_id: principal,
    })
  }

  const devise = (['DZD', 'USD', 'EUR'] as const).find((d) => d === envoi.devise) ?? 'DZD'
  const compte = envoi.compte_id && estIdentifiant(envoi.compte_id) ? ((await listerComptes()).find((c) => c.id === envoi.compte_id) ?? null) : null
  const depenses = (envoi.depenses ?? []).slice(0, 1000).map((d) => ({
    date: String(d.date ?? ''),
    libelle: String(d.libelle ?? '').slice(0, 240),
    reference: String(d.reference ?? '').slice(0, 60),
    marchand: String(d.marchand ?? '').slice(0, 80),
    montant: Math.round(Number(d.montant) * 100) / 100,
    categorie: (CATEGORIES as readonly string[]).includes(String(d.categorie)) ? String(d.categorie) : 'a_classer',
    devise,
    compte_id: compte?.id ?? null,
  }))
  if (depenses.some((d) => !estDate(d.date) || !(d.montant > 0))) return { erreur: 'Une sortie cochée est incomplète. Réessaie.' }

  // Chèques déjà enregistrés : encaissés, ou rejetés par la banque, à la date du relevé.
  const encaisses = (envoi.encaissements ?? []).filter((e) => e.paiement_id && estIdentifiant(e.paiement_id) && estDate(String(e.date ?? ''))).slice(0, 200)
  for (const e of encaisses) {
    const { error } = await supabase
      .from('paiements')
      .update({ cheque_statut: 'encaisse', encaisse_date: e.date })
      .eq('id', e.paiement_id!)
      .in('cheque_statut', ['recu', 'depose'])
    if (error) return { erreur: 'Un chèque n’a pas pu passer en encaissé. Réessaie.' }
    if (principal) await supabase.from('paiements').update({ compte_id: principal }).eq('id', e.paiement_id!).is('compte_id', null)
  }
  const rejets = (envoi.rejets ?? []).filter((e) => e.paiement_id && estIdentifiant(e.paiement_id) && estDate(String(e.date ?? ''))).slice(0, 200)
  for (const e of rejets) {
    const { error } = await supabase
      .from('paiements')
      .update({ cheque_statut: 'rejete', rejet_date: e.date, rejet_motif: 'Rejet lu sur le relevé' })
      .eq('id', e.paiement_id!)
      .neq('cheque_statut', 'rejete')
    if (error) return { erreur: 'Un chèque n’a pas pu passer en rejeté. Réessaie.' }
  }

  if (lignes.length) {
    const { error } = await supabase.from('paiements').insert(lignes)
    if (error) return { erreur: 'Les paiements n’ont pas pu être enregistrés. Rien n’a changé, réessaie.' }
  }
  if (depenses.length) {
    const { error } = await supabase
      .from('depenses')
      .upsert(depenses, { onConflict: 'user_id,date,reference,libelle,montant', ignoreDuplicates: true })
    if (error) return { erreur: `${lignes.length ? 'Les paiements sont enregistrés, mais les' : 'Les'} frais n’ont pas pu l’être. Réessaie.`, paiements: lignes.length }
  }

  // Sadaka : chaque rémunération de la banque devient une sortie du compte, sur son montant brut, une seule fois.
  const sadakas = compte
    ? (envoi.sadakas ?? [])
        .filter((x) => estDate(String(x.date ?? '')) && Number(x.montant) > 0 && x.ref)
        .slice(0, 100)
        .map((x) => ({
          date: String(x.date),
          genre: 'depense',
          de: compte.id,
          montant: Math.round(Number(x.montant) * 100) / 100,
          libelle: `Sadaka : ${String(x.libelle ?? '').slice(0, 120)} (brut)`,
          categorie: 'sadaka',
          ref_releve: String(x.ref).slice(0, 300),
        }))
    : []
  // Celles déjà sorties (même ligne de relevé) ne sont pas reprises.
  const { data: dejaLa } = sadakas.length ? await supabase.from('mouvements').select('ref_releve').eq('de', compte!.id).in('ref_releve', sadakas.map((x) => x.ref_releve)) : { data: [] }
  const vues = new Set(((dejaLa ?? []) as { ref_releve: string }[]).map((m) => m.ref_releve))
  const nouvelles = sadakas.filter((x) => !vues.has(x.ref_releve))
  if (nouvelles.length) {
    const { error } = await supabase.from('mouvements').insert(nouvelles)
    if (error) return { erreur: 'La Sadaka n’a pas pu être ajoutée. Réessaie.' }
  }
  // Le solde de la banque : celui de la dernière opération du relevé.
  const solde = envoi.solde && estDate(String(envoi.solde.date ?? '')) && Number.isFinite(Number(envoi.solde.montant)) ? envoi.solde : null
  if (compte && solde) {
    const { data: meme } = await supabase.from('soldes_banque').select('id').eq('compte_id', compte.id).eq('date', String(solde.date)).eq('montant', Number(solde.montant)).limit(1)
    if (!meme?.length) await supabase.from('soldes_banque').insert({ compte_id: compte.id, date: String(solde.date), montant: Number(solde.montant) })
  }

  revalidatePath('/tresorerie', 'layout')
  revalidatePath('/factures', 'layout')
  revalidatePath('/frais')
  revalidatePath('/fiscalite')
  revalidatePath('/tableau-de-bord')
  const morceaux = [
    encaisses.length ? `${encaisses.length} chèque${encaisses.length > 1 ? 's' : ''} encaissé${encaisses.length > 1 ? 's' : ''}` : '',
    rejets.length ? `${rejets.length} chèque${rejets.length > 1 ? 's' : ''} rejeté${rejets.length > 1 ? 's' : ''}` : '',
    lignes.length ? `${lignes.length} paiement${lignes.length > 1 ? 's' : ''} enregistré${lignes.length > 1 ? 's' : ''}` : '',
    depenses.length ? `${depenses.length} frais ajouté${depenses.length > 1 ? 's' : ''} à Mes frais` : '',
    nouvelles.length ? `Sadaka ajoutée (${nouvelles.length} rémunération${nouvelles.length > 1 ? 's' : ''})` : '',
    compte && solde ? `solde de ${compte.nom} mis à jour` : '',
  ].filter(Boolean)
  return { ok: morceaux.length ? `${morceaux.join(', ')}.` : 'Rien à enregistrer.', paiements: lignes.length, depenses: depenses.length }
}
