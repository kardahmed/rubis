'use server'

import { revalidatePath } from 'next/cache'
import { estDate, joursEntre } from '@/lib/calculs'
import { estIdentifiant, listerClients, listerFactures, listerPaiements } from '@/lib/donnees'
import { CATEGORIES, categoriser, lireEntree, lireReleve, type Categorie } from '@/lib/releve'
import { utilisateur } from '@/lib/supabase/server'

export type Entree = {
  cle: string
  date: string
  libelle: string
  reference: string
  montant: number
  mode: 'cheque' | 'virement' | 'autre'
  cheque: string
  // deja : le paiement est déjà dans Rubis ; trouve : Rubis propose une facture ; choisir : à toi de choisir.
  etat: 'deja' | 'trouve' | 'choisir'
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
}

export type FactureOuverte = { id: string; numero: string; client_nom: string; reste: number }

export type Analyse = {
  erreur?: string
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

  const [factures, paiements, clients, deja] = await Promise.all([
    listerFactures(),
    listerPaiements(lecture.debut ?? '2000-01-01', '2999-12-31'),
    listerClients(),
    supabase
      .from('depenses')
      .select('date,reference,libelle,montant')
      .gte('date', lecture.debut ?? '2000-01-01')
      .lte('date', lecture.fin ?? '2999-12-31'),
  ])

  // ---------- Entrées ----------
  const groupeDe = new Map(clients.map((c) => [c.id, c.groupe_id]))
  const ouvertes = factures.filter((f) => f.reste > 0)
  const resteParFacture = new Map(ouvertes.map((f) => [f.id, f.reste]))
  const entrees: Entree[] = lecture.operations
    .filter((o) => o.credit > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((o, i) => {
      const { mode, cheque, tireur } = lireEntree(o)
      const montant = Math.round(o.credit)
      const base = { cle: `e${i}`, date: o.date, libelle: o.libelle, reference: o.reference, montant, mode, cheque }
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
  const sorties: Sortie[] = lues.map((o, i) => {
    const montant = Math.round(o.debit * 100) / 100
    return {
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
    entrees,
    sorties,
    factures: ouvertes.map((f) => ({ id: f.id, numero: f.numero ?? '', client_nom: f.client_nom, reste: f.reste })),
  }
}

export type Resultat = { erreur?: string; ok?: string; paiements?: number; depenses?: number }

type Envoi = {
  paiements?: { facture_id?: string; date?: string; montant?: number; mode?: string; cheque?: string }[]
  depenses?: { date?: string; libelle?: string; reference?: string; marchand?: string; montant?: number; categorie?: string }[]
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
    })
  }

  const depenses = (envoi.depenses ?? []).slice(0, 1000).map((d) => ({
    date: String(d.date ?? ''),
    libelle: String(d.libelle ?? '').slice(0, 240),
    reference: String(d.reference ?? '').slice(0, 60),
    marchand: String(d.marchand ?? '').slice(0, 80),
    montant: Math.round(Number(d.montant) * 100) / 100,
    categorie: (CATEGORIES as readonly string[]).includes(String(d.categorie)) ? String(d.categorie) : 'a_classer',
  }))
  if (depenses.some((d) => !estDate(d.date) || !(d.montant > 0))) return { erreur: 'Une sortie cochée est incomplète. Réessaie.' }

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

  revalidatePath('/factures', 'layout')
  revalidatePath('/frais')
  revalidatePath('/fiscalite')
  revalidatePath('/tableau-de-bord')
  const morceaux = [
    lignes.length ? `${lignes.length} paiement${lignes.length > 1 ? 's' : ''} enregistré${lignes.length > 1 ? 's' : ''}` : '',
    depenses.length ? `${depenses.length} frais ajouté${depenses.length > 1 ? 's' : ''} à Mes frais` : '',
  ].filter(Boolean)
  return { ok: morceaux.length ? `${morceaux.join(', ')}.` : 'Rien à enregistrer.', paiements: lignes.length, depenses: depenses.length }
}
