// Lectures de la trésorerie : ses comptes, ses mouvements, les soldes recopiés et les paiements arrivés sur un compte.
import { calculerBudget, nomBudget } from './budgets'
import { estIdentifiant, lireProfil, listerBudgetsOuverts } from './donnees'
import { enDa, type Taux } from './projets'
import { createClient } from './supabase/server'
import {
  COLONNES_COMPTE,
  COLONNES_MOUVEMENT,
  typerCompte,
  typerMouvement,
  type Compte,
  type Mouvement,
  type PaiementRecu,
  type DeviseCompte,
  type SoldeBanque,
} from './tresorerie'

// Le compte principal d'abord, puis les comptes en banque dans l'ordre où il les a ajoutés, « Espèces en main » à la fin.
const rang = (c: Compte) => (c.principal ? 0 : c.genre === 'banque' ? 1 : 2)

export async function listerComptes(): Promise<Compte[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('comptes').select(COLONNES_COMPTE).order('created_at')
  if (error) throw new Error(`Lecture des comptes : ${error.message}`)
  return ((data ?? []) as Compte[]).map(typerCompte).sort((a, b) => rang(a) - rang(b))
}

// « Espèces en main » existe d'office : créé la première fois qu'on en a besoin.
export async function compteEspeces(): Promise<string | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('tresorerie_especes')
  if (error || !data) return null
  return data as string
}

type LignePaiement = {
  id: string
  facture_id: string
  date: string
  mode: 'virement' | 'cheque' | 'especes'
  montant: number
  timbre: number
  cheque_statut: string | null
  encaisse_date: string | null
  compte_id: string
  created_at: string
}

export type Tresorerie = {
  comptes: Compte[]
  mouvements: Mouvement[]
  soldes: SoldeBanque[]
  paiements: PaiementRecu[]
  // Nom d'un bon de commande (avec son client), pour les achats de devises et la pub payée.
  nomsBC: Map<string, string>
}

export async function lireTresorerie(): Promise<Tresorerie> {
  const supabase = await createClient()
  const [comptes, mouvements, soldes, paiements, verses, llc] = await Promise.all([
    listerComptes(),
    supabase.from('mouvements').select(COLONNES_MOUVEMENT).order('date', { ascending: false }).order('created_at', { ascending: false }),
    supabase.from('soldes_banque').select('id,compte_id,date,montant,created_at').order('date', { ascending: false }),
    supabase
      .from('paiements')
      .select('id,facture_id,date,mode,montant,timbre,cheque_statut,encaisse_date,compte_id,created_at')
      .not('compte_id', 'is', null),
    // « La LLC te verse » (partie 3) : l'argent de la LLC arrivé sur un de ses comptes.
    supabase.from('llc_mouvements').select('id,date,vers_toi,montant,libelle,created_at').eq('genre', 'verse'),
    supabase.from('llc').select('nom').maybeSingle(),
  ])
  if (mouvements.error) throw new Error(`Lecture des mouvements : ${mouvements.error.message}`)
  if (verses.error) throw new Error(`Lecture de ce que la LLC t'a versé : ${verses.error.message}`)
  const nomLlc = (llc.data as { nom: string } | null)?.nom || 'La LLC'
  const recusLlc = (verses.data as { id: string; date: string; vers_toi: string; montant: number | string; libelle: string; created_at: string }[]).map((v) => ({
    id: `llc-${v.id}`,
    facture_id: '',
    facture_numero: v.libelle || 'Versé par la LLC',
    client_nom: nomLlc,
    mode: 'llc' as const,
    date: v.date,
    montant: Number(v.montant),
    timbre: 0,
    compte_id: v.vers_toi,
    created_at: v.created_at,
  }))
  if (soldes.error) throw new Error(`Lecture des soldes : ${soldes.error.message}`)
  if (paiements.error) throw new Error(`Lecture des paiements : ${paiements.error.message}`)

  // Un chèque arrive sur le compte le jour où il est encaissé ; rejeté ou pas encore encaissé, il ne compte pas.
  const recus = (paiements.data as LignePaiement[]).filter((p) => p.mode !== 'cheque' || (p.cheque_statut === 'encaisse' && p.encaisse_date))
  const idsFactures = [...new Set(recus.map((p) => p.facture_id))]
  const lus = mouvements.data as Mouvement[]
  const idsBC = [...new Set(lus.map((m) => m.budget_id).filter((x): x is string => !!x))]
  const [factures, budgets] = await Promise.all([
    idsFactures.length ? supabase.from('factures_vue').select('id,numero,client_nom').in('id', idsFactures) : Promise.resolve({ data: [], error: null }),
    idsBC.length ? supabase.from('budgets').select('id,genre,numero,client_id,factures!budgets_facture_id_fkey(numero)').in('id', idsBC) : Promise.resolve({ data: [], error: null }),
  ])
  if (factures.error) throw new Error(`Lecture des factures : ${factures.error.message}`)
  if (budgets.error) throw new Error(`Lecture des bons de commande : ${budgets.error.message}`)
  const parFacture = new Map((factures.data as { id: string; numero: string | null; client_nom: string }[]).map((f) => [f.id, f]))
  // Le numéro d'un budget payé d'avance est celui de sa facture : il se lit sur la facture jointe, pas sur le budget.
  const lignesBC = (budgets.data as unknown as { id: string; genre: 'bc' | 'avance'; numero: string | null; client_id: string; factures: { numero: string | null } | null }[]).map(
    (b) => ({ id: b.id, genre: b.genre, numero: b.numero, client_id: b.client_id, facture_numero: b.factures?.numero ?? null }),
  )
  const idsClients = [...new Set(lignesBC.map((b) => b.client_id))]
  const clients = idsClients.length ? await supabase.from('clients').select('id,nom').in('id', idsClients) : { data: [], error: null }
  if (clients.error) throw new Error(`Lecture des clients : ${clients.error.message}`)
  const nomsClients = new Map((clients.data as { id: string; nom: string }[]).map((c) => [c.id, c.nom]))

  return {
    comptes,
    mouvements: lus.map(typerMouvement),
    soldes: (soldes.data as SoldeBanque[]).map((s) => ({ ...s, montant: Number(s.montant) })),
    paiements: [
      ...recus.map((p) => ({
        id: p.id,
        facture_id: p.facture_id,
        facture_numero: parFacture.get(p.facture_id)?.numero ?? '',
        client_nom: parFacture.get(p.facture_id)?.client_nom ?? '',
        mode: p.mode,
        date: p.mode === 'cheque' ? (p.encaisse_date as string) : p.date,
        montant: Number(p.montant),
        timbre: Number(p.timbre),
        compte_id: p.compte_id,
        created_at: p.created_at,
      })),
      ...recusLlc,
    ],
    nomsBC: new Map(lignesBC.map((b) => [b.id, [nomBudget(b), nomsClients.get(b.client_id)].filter(Boolean).join(', ')])),
  }
}

export async function lireCompte(id: string): Promise<Compte | null> {
  if (!estIdentifiant(id)) return null
  return (await listerComptes()).find((c) => c.id === id) ?? null
}

// Les bons de commande ouverts, pour rattacher un achat de devises ou une pub payée : [id, « BC 2026-012, client »].
export async function choixBC(): Promise<[string, string][]> {
  return (await listerBudgetsOuverts()).filter((b) => b.genre === 'bc').map((b) => [b.id, [nomBudget(b), b.client_nom].filter(Boolean).join(', ')])
}

// ---------- Frais d'une facture (maquette validée le 06/12/2026) ----------
// Une dépense de la trésorerie peut viser une facture validée : ce que le client a payé, moins ces frais, dit ce que la facture rapporte.
// Rien de tout cela n'est montré au client (ni PDF, ni espace).

export type DepenseFacture = { id: string; date: string; libelle: string; montant: number; devise: DeviseCompte; compte_nom: string; montant_da: number | null; categorie: string | null }

export const tauxDuProfil = (p: { taux_dollar: number | null; taux_euro: number | null }): Taux => ({
  usd: p.taux_dollar ? Number(p.taux_dollar) : null,
  eur: p.taux_euro ? Number(p.taux_euro) : null,
})

async function lireDepenses(factureId: string | null, devis?: { id: string; factures: string[] }): Promise<DepenseFacture[]> {
  const supabase = await createClient()
  const requete = supabase.from('mouvements').select('id,date,libelle,montant,de,created_at,categorie,facture_id').eq('genre', 'depense')
  // Les frais d'un devis : liés au devis lui-même, ou à une de ses factures (lot 5, 09/12/2026).
  const triee = devis
    ? requete.or([`devis_id.eq.${devis.id}`, ...(devis.factures.length ? [`facture_id.in.(${devis.factures.join(',')})`] : [])].join(',')).order('date').order('created_at')
    : factureId
      ? requete.eq('facture_id', factureId).order('date').order('created_at')
      : requete.is('facture_id', null).is('devis_id', null).order('date', { ascending: false }).order('created_at', { ascending: false }).limit(200)
  const [mouvements, comptes, profil] = await Promise.all([triee, listerComptes(), lireProfil()])
  if (mouvements.error) throw new Error(`Lecture des dépenses : ${mouvements.error.message}`)
  const taux = tauxDuProfil(profil)
  const parCompte = new Map(comptes.map((c) => [c.id, c]))
  return (mouvements.data as { id: string; date: string; libelle: string; montant: number | string; de: string; categorie: string | null }[]).map((m) => {
    const compte = parCompte.get(m.de)
    const devise = compte?.devise ?? 'DZD'
    const montant = Number(m.montant)
    return { id: m.id, date: m.date, libelle: m.libelle, montant, devise, compte_nom: compte?.nom ?? '', montant_da: enDa(montant, devise, taux), categorie: m.categorie }
  })
}

// Les frais d'une facture : ses dépenses, de la plus ancienne à la plus récente.
export async function lireFraisFacture(factureId: string): Promise<DepenseFacture[]> {
  if (!estIdentifiant(factureId)) return []
  return lireDepenses(factureId)
}

// Les dépenses qui ne visent encore aucune facture, les plus récentes d'abord (200 au plus), pour en lier une après coup.
// Les frais d'un devis et de ses factures, du plus ancien au plus récent.
export async function lireFraisDevis(devisId: string, factures: string[]): Promise<DepenseFacture[]> {
  if (!estIdentifiant(devisId)) return []
  return lireDepenses(null, { id: devisId, factures: factures.filter(estIdentifiant) })
}

export async function listerDepensesSansFacture(): Promise<DepenseFacture[]> {
  return lireDepenses(null)
}

// Les factures validées qu'une dépense peut viser, les plus récentes d'abord : [id, « FAC 2026-007, client »].
export async function choixFactures(): Promise<[string, string][]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('factures_vue')
    .select('id,numero,client_nom,date')
    .eq('statut', 'validee')
    .order('date', { ascending: false })
    .order('numero', { ascending: false })
    .limit(100)
  if (error) throw new Error(`Lecture des factures : ${error.message}`)
  return (data as { id: string; numero: string; client_nom: string }[]).map((f) => [f.id, `${f.numero}, ${f.client_nom}`])
}

// Les sorties d'une année, rangées par catégorie (09/12/2026), en DA au taux du profil.
// « sans » : les sorties pas encore classées.
export type SortiesCategorie = { categorie: string | null; montant_da: number; nombre: number; sans_taux: number }
export async function sortiesParCategorie(annee: number): Promise<SortiesCategorie[]> {
  return sortiesEntre(`${annee}-01-01`, `${annee}-12-31`)
}

// Les sorties d'une période par catégorie, en DA (point de caisse du mois, lot 6).
export async function sortiesEntre(du: string, au: string): Promise<SortiesCategorie[]> {
  const supabase = await createClient()
  const [mouvements, comptes, profil] = await Promise.all([
    supabase
      .from('mouvements')
      .select('montant,de,categorie,genre')
      .in('genre', ['depense', 'pub', 'pour_moi'])
      .gte('date', du)
      .lte('date', au),
    listerComptes(),
    lireProfil(),
  ])
  if (mouvements.error) throw new Error(`Lecture des sorties : ${mouvements.error.message}`)
  const taux = tauxDuProfil(profil)
  const parCompte = new Map(comptes.map((c) => [c.id, c]))
  const total = new Map<string | null, SortiesCategorie>()
  for (const m of mouvements.data as { montant: number | string; de: string; categorie: string | null; genre: string }[]) {
    const cle = m.categorie ?? (m.genre === 'pub' ? 'pub' : m.genre === 'pour_moi' ? 'pris_pour_moi' : null)
    const ligne = total.get(cle) ?? { categorie: cle, montant_da: 0, nombre: 0, sans_taux: 0 }
    const da = enDa(Number(m.montant), parCompte.get(m.de)?.devise ?? 'DZD', taux)
    ligne.nombre += 1
    if (da === null) ligne.sans_taux += 1
    else ligne.montant_da += da
    total.set(cle, ligne)
  }
  return [...total.values()]
}

// Les budgets Ads des clients pour les lots de dollars : le vrai budget pub en dollars, au taux facturé (le taux tout
// compris figé sur le budget). « paye » : ce que ses factures ont déjà rapporté ; un budget payé d'avance par un devis en
// plusieurs factures les compte toutes (corrigé le 17/12/2026 : la quantité était lue en dinars, et une seule facture comptait).
export async function budgetsPourLots(): Promise<import('./lots').BudgetPourLots[]> {
  const supabase = await createClient()
  const [budgets, clients] = await Promise.all([
    supabase
      .from('budgets')
      .select('id,client_id,numero,date,budget,part_pct,taux,transaction_pct,etat,facture_id,facture_fin_id')
      .in('etat', ['ouvert', 'termine'])
      .not('taux', 'is', null),
    supabase.from('clients').select('id,nom'),
  ])
  if (budgets.error) throw new Error(`Lecture des budgets : ${budgets.error.message}`)
  type Ligne = {
    id: string
    client_id: string
    numero: string | null
    date: string
    budget: number
    part_pct: number | null
    taux: number
    transaction_pct: number | null
    facture_id: string | null
    facture_fin_id: string | null
  }
  const lignes = budgets.data as Ligne[]
  if (!lignes.length) return []
  const [factures, remplacees] = await Promise.all([
    supabase.from('factures_vue').select('id,numero,devis_id,paye,statut'),
    supabase.from('factures').select('id').not('remplacee_par', 'is', null),
  ])
  if (factures.error) throw new Error(`Lecture des factures des budgets : ${factures.error.message}`)
  if (remplacees.error) throw new Error(`Lecture des factures remplacées : ${remplacees.error.message}`)
  const horsJeu = new Set((remplacees.data as { id: string }[]).map((f) => f.id))
  const toutes = (factures.data as { id: string; numero: string | null; devis_id: string | null; paye: number; statut: string }[]).filter((f) => f.statut === 'validee' && !horsJeu.has(f.id))
  const noms = new Map(((clients.data ?? []) as { id: string; nom: string }[]).map((c) => [c.id, c.nom]))
  return lignes.map((b) => {
    const principale = toutes.find((f) => f.id === (b.facture_id ?? b.facture_fin_id))
    // Payé d'avance : avec la facture du budget comptent les autres factures du même devis.
    const ensemble = !principale ? [] : b.facture_id && principale.devis_id ? toutes.filter((f) => f.devis_id === principale.devis_id) : [principale]
    const c = calculerBudget({ budget: Number(b.budget), commission_pct: 0, part_pct: b.part_pct === null ? 100 : Number(b.part_pct), taux: Number(b.taux), transaction_pct: Number(b.transaction_pct ?? 0) })
    return {
      id: b.id,
      facture_id: b.facture_id ?? b.facture_fin_id,
      nom: `${noms.get(b.client_id) ?? 'Client'}${b.numero ? `, BC ${b.numero}` : principale?.numero ? `, ${principale.numero}` : ''}`,
      date: b.date,
      quantite: c.dollars,
      taux: c.toutCompris,
      paye: ensemble.reduce((t, f) => t + Number(f.paye), 0),
      factures: ensemble.map((f) => f.numero ?? '').filter(Boolean).sort((x, y) => x.localeCompare(y, 'fr')),
    }
  })
}
