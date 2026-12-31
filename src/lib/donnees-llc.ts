import { cache } from 'react'
// Lectures de la LLC : ses informations et ses clients. Ses tables sont à part de celles de l'auto-entreprise.
import { estIdentifiant } from './donnees'
import { LLC_VIDE, type AbonnementLlc, type BudgetLlc, type ClientLlc, type DeviseLlc, type DevisLlc, type FactureLlc, type Llc, type PaiementFactureLlc } from './llc'
import { COLONNES_COMPTE_LLC, COLONNES_MOUVEMENT_LLC, typerCompteLlc, typerMouvementLlc, type CompteLlc, type MouvementLlc, type ReglementLlc } from './tresorerie-llc'
import type { SoldeBanque } from './tresorerie'
import { createClient } from './supabase/server'

// Ses informations : vides tant qu'il ne les a pas enregistrées.
async function lireLlcLu(): Promise<Llc> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc').select('nom,pays,adresse,email,telephone,ein,virement_usd,virement_eur,prefixe,prochain,prefixe_devis,prochain_devis,prefixe_bc,prochain_bc,prefixe_avoir,prochain_avoir').maybeSingle()
  if (error) throw new Error(`Lecture des informations de la LLC : ${error.message}`)
  return data ? { ...(data as Llc), prochain: Number((data as Llc).prochain), prochain_devis: Number((data as Llc).prochain_devis), prochain_bc: Number((data as Llc).prochain_bc), prochain_avoir: Number((data as Llc).prochain_avoir) } : LLC_VIDE
}

// Sa marge et ses frais (30/12/2026) : à 0 tant que la colonne n'est pas lue.
const CHAMPS_CLIENT = 'id,nom,pays,adresse,email,numero_fiscal,devise,paiement,marge_pct,frais_pct,en_ae,created_at'
const versClientLlc = (c: Record<string, unknown>): ClientLlc => ({ ...(c as ClientLlc), marge_pct: Number(c.marge_pct ?? 0), frais_pct: Number(c.frais_pct ?? 0) })

export async function listerClientsLlc(): Promise<ClientLlc[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_clients').select(CHAMPS_CLIENT).order('nom')
  if (error) throw new Error(`Lecture des clients de la LLC : ${error.message}`)
  return ((data ?? []) as Record<string, unknown>[]).map(versClientLlc)
}

export async function lireClientLlc(id: string): Promise<ClientLlc | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_clients').select(CHAMPS_CLIENT).eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture du client de la LLC : ${error.message}`)
  return data ? versClientLlc(data as Record<string, unknown>) : null
}

// ---------- Factures de la LLC (lot 2) ----------

const CHAMPS_FACTURE =
  'id,client_id,statut,numero,date,echeance,devise,paiement,lien_stripe,objet,remise_type,remise_valeur,projet_id,vers_ae,de_ae,created_at,llc_clients(nom,pays),llc_lignes(designation,detail,quantite,prix,position),llc_paiements(id,date,montant,frais,mode,compte_id,created_at,cheque_numero,cheque_banque,justificatif),llc_avoirs(id,numero,date,montant,motif)'
type LigneBrute = { designation: string; detail: string; quantite: number | string; prix: number | string; position: number }
type PaiementBrut = Omit<PaiementFactureLlc, 'montant' | 'frais'> & { montant: number | string; frais: number | string }
type FactureBrute = Omit<FactureLlc, 'lignes' | 'client_nom' | 'client_pays' | 'paiements' | 'paye' | 'avoirs' | 'avoir'> & {
  llc_clients: { nom: string; pays: string } | null
  llc_lignes: LigneBrute[] | null
  llc_paiements: PaiementBrut[] | null
  llc_avoirs: { id: string; numero: string; date: string; montant: number | string; motif: string }[] | null
}

const versFacture = ({ llc_clients, llc_lignes, llc_paiements, llc_avoirs, ...f }: FactureBrute): FactureLlc => {
  const paiements = [...(llc_paiements ?? [])]
    .map((p) => ({ ...p, montant: Number(p.montant), frais: Number(p.frais) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at))
  const avoirs = [...(llc_avoirs ?? [])].map((a) => ({ ...a, montant: Number(a.montant) })).sort((a, b) => a.date.localeCompare(b.date) || a.numero.localeCompare(b.numero))
  return {
    ...f,
    avoirs,
    avoir: Math.round(avoirs.reduce((t, a) => t + a.montant * 100, 0)) / 100,
    remise_valeur: Number(f.remise_valeur ?? 0),
    client_nom: llc_clients?.nom ?? '',
    client_pays: llc_clients?.pays ?? '',
    lignes: [...(llc_lignes ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((l) => ({ designation: l.designation, detail: l.detail, quantite: Number(l.quantite), prix: Number(l.prix) })),
    paiements,
    paye: Math.round(paiements.reduce((t, p) => t + p.montant * 100, 0)) / 100,
  }
}

// Les brouillons d'abord, puis les factures de la plus récente à la plus ancienne.
export async function listerFacturesLlc(): Promise<FactureLlc[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_factures').select(CHAMPS_FACTURE).order('date', { ascending: false }).order('created_at', { ascending: false })
  if (error) throw new Error(`Lecture des factures de la LLC : ${error.message}`)
  const factures = (data as unknown as FactureBrute[]).map(versFacture)
  return [...factures.filter((f) => f.statut === 'brouillon'), ...factures.filter((f) => f.statut !== 'brouillon')]
}

export async function lireFactureLlc(id: string): Promise<FactureLlc | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_factures').select(CHAMPS_FACTURE).eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture de la facture de la LLC : ${error.message}`)
  return data ? versFacture(data as unknown as FactureBrute) : null
}

// ---------- Trésorerie de la LLC (lot 3) ----------

export async function listerComptesLlc(): Promise<CompteLlc[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_comptes').select(COLONNES_COMPTE_LLC).order('created_at')
  if (error) throw new Error(`Lecture des comptes de la LLC : ${error.message}`)
  return (data as CompteLlc[]).map(typerCompteLlc)
}

export async function lireCompteLlc(id: string): Promise<CompteLlc | null> {
  if (!estIdentifiant(id)) return null
  return (await listerComptesLlc()).find((c) => c.id === id) ?? null
}

export type TresorerieLlc = {
  comptes: CompteLlc[]
  mouvements: MouvementLlc[]
  reglements: ReglementLlc[]
  soldes: SoldeBanque[]
  // Ses comptes à lui (pour « La LLC te verse ») : leur nom.
  tesComptes: Map<string, string>
}

export async function lireTresorerieLlc(): Promise<TresorerieLlc> {
  const supabase = await createClient()
  const [comptes, mouvements, soldes, paiements, siens] = await Promise.all([
    listerComptesLlc(),
    supabase.from('llc_mouvements').select(COLONNES_MOUVEMENT_LLC).order('date', { ascending: false }).order('created_at', { ascending: false }),
    supabase.from('llc_soldes').select('id,compte_id,date,montant,created_at').order('date', { ascending: false }),
    supabase.from('llc_paiements').select('id,facture_id,compte_id,mode,date,montant,frais,created_at,llc_factures(numero,llc_clients(nom))'),
    supabase.from('comptes').select('id,nom'),
  ])
  if (mouvements.error) throw new Error(`Lecture des mouvements de la LLC : ${mouvements.error.message}`)
  if (soldes.error) throw new Error(`Lecture des soldes de la LLC : ${soldes.error.message}`)
  if (paiements.error) throw new Error(`Lecture des paiements de la LLC : ${paiements.error.message}`)
  if (siens.error) throw new Error(`Lecture de tes comptes : ${siens.error.message}`)
  type Brut = Omit<ReglementLlc, 'facture_numero' | 'client_nom' | 'montant' | 'frais'> & {
    montant: number | string
    frais: number | string
    llc_factures: { numero: string | null; llc_clients: { nom: string } | null } | null
  }
  return {
    comptes,
    mouvements: (mouvements.data as MouvementLlc[]).map(typerMouvementLlc),
    soldes: (soldes.data as SoldeBanque[]).map((x) => ({ ...x, montant: Number(x.montant) })),
    reglements: (paiements.data as unknown as Brut[]).map(({ llc_factures, ...p }) => ({
      ...p,
      montant: Number(p.montant),
      frais: Number(p.frais),
      facture_numero: llc_factures?.numero ?? '',
      client_nom: llc_factures?.llc_clients?.nom ?? '',
    })),
    tesComptes: new Map((siens.data as { id: string; nom: string }[]).map((c) => [c.id, c.nom])),
  }
}

// Lu une seule fois par affichage de page.
export const lireLlc = cache(lireLlcLu)

// ---------- Encaissements de la LLC (30/12/2026) : chaque paiement reçu, avec son moyen, dans la devise de sa facture ----------

export type EncaissementLlc = {
  id: string
  facture_id: string
  facture_numero: string
  client_id: string
  client_nom: string
  devise: 'USD' | 'EUR'
  mode: 'stripe' | 'virement' | 'especes' | 'cheque'
  date: string
  montant: number
  cheque_numero: string
  cheque_banque: string
  justificatif: string
}
type EncaissementBrut = Omit<EncaissementLlc, 'facture_numero' | 'client_id' | 'client_nom' | 'devise' | 'montant'> & {
  montant: number | string
  llc_factures: { numero: string | null; devise: 'USD' | 'EUR'; client_id: string; llc_clients: { nom: string } | null } | null
}

export async function listerEncaissementsLlc(): Promise<EncaissementLlc[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('llc_paiements')
    .select('id,facture_id,mode,date,montant,cheque_numero,cheque_banque,justificatif,llc_factures(numero,devise,client_id,llc_clients(nom))')
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw new Error(`Lecture des encaissements de la LLC : ${error.message}`)
  return ((data ?? []) as unknown as EncaissementBrut[]).map(({ llc_factures: f, ...p }) => ({
    ...p,
    montant: Number(p.montant),
    facture_numero: f?.numero ?? '',
    client_id: f?.client_id ?? '',
    client_nom: f?.llc_clients?.nom ?? '',
    devise: f?.devise ?? 'USD',
  }))
}

// ---------- Devis de la LLC (31/12/2026) ----------

const CHAMPS_DEVIS = 'id,client_id,statut,numero,date,validite,devise,objet,remise_type,remise_valeur,facture_id,created_at,llc_clients(nom,pays),llc_devis_lignes(designation,detail,quantite,prix,position)'
type DevisBrut = Omit<DevisLlc, 'lignes' | 'client_nom' | 'client_pays'> & { llc_clients: { nom: string; pays: string } | null; llc_devis_lignes: LigneBrute[] | null }
const versDevis = ({ llc_clients, llc_devis_lignes, ...d }: DevisBrut): DevisLlc => ({
  ...d,
  remise_valeur: Number(d.remise_valeur ?? 0),
  client_nom: llc_clients?.nom ?? '',
  client_pays: llc_clients?.pays ?? '',
  lignes: [...(llc_devis_lignes ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((l) => ({ designation: l.designation, detail: l.detail, quantite: Number(l.quantite), prix: Number(l.prix) })),
})

export async function listerDevisLlc(): Promise<DevisLlc[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_devis').select(CHAMPS_DEVIS).order('date', { ascending: false }).order('created_at', { ascending: false })
  if (error) throw new Error(`Lecture des devis de la LLC : ${error.message}`)
  const devis = (data as unknown as DevisBrut[]).map(versDevis)
  return [...devis.filter((d) => d.statut === 'brouillon'), ...devis.filter((d) => d.statut !== 'brouillon')]
}

export async function lireDevisLlc(id: string): Promise<DevisLlc | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_devis').select(CHAMPS_DEVIS).eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture du devis de la LLC : ${error.message}`)
  return data ? versDevis(data as unknown as DevisBrut) : null
}

// ---------- Abonnements de la LLC (31/12/2026) ----------

const CHAMPS_ABONNEMENT = 'id,client_id,devise,echeance,llc_clients(nom),llc_abonnement_elements(nom,prix_an,cout_an,position)'
type AbonnementBrut = {
  id: string
  client_id: string
  devise: DeviseLlc
  echeance: string
  llc_clients: { nom: string } | null
  llc_abonnement_elements: { nom: string; prix_an: number | string; cout_an: number | string; position: number }[] | null
}
const versAbonnement = (a: AbonnementBrut): AbonnementLlc => {
  const elements = [...(a.llc_abonnement_elements ?? [])]
    .sort((x, y) => x.position - y.position)
    .map((e) => ({ nom: e.nom, prix_an: Number(e.prix_an), cout_an: Number(e.cout_an) }))
  const somme = (cle: 'prix_an' | 'cout_an') => Math.round(elements.reduce((t, e) => t + e[cle] * 100, 0)) / 100
  return { id: a.id, client_id: a.client_id, client_nom: a.llc_clients?.nom ?? '', devise: a.devise, echeance: a.echeance, elements, prix: somme('prix_an'), cout: somme('cout_an') }
}

export async function listerAbonnementsLlc(clientId?: string): Promise<AbonnementLlc[]> {
  const supabase = await createClient()
  let requete = supabase.from('llc_abonnements').select(CHAMPS_ABONNEMENT).order('echeance').order('created_at')
  if (clientId) requete = requete.eq('client_id', clientId)
  const { data, error } = await requete
  if (error) throw new Error(`Lecture des abonnements de la LLC : ${error.message}`)
  return (data as unknown as AbonnementBrut[]).map(versAbonnement)
}

export async function lireAbonnementLlc(id: string): Promise<AbonnementLlc | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_abonnements').select(CHAMPS_ABONNEMENT).eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture de l’abonnement de la LLC : ${error.message}`)
  return data ? versAbonnement(data as unknown as AbonnementBrut) : null
}

// ---------- Bons de commande et budgets Ads de la LLC (31/12/2026) ----------

const CHAMPS_BUDGET = 'id,client_id,genre,numero,facture_id,date,devise,budget,commission_pct,part_pct,taux,transaction_pct,etat,llc_factures(numero)'
type BudgetBrut = Omit<BudgetLlc, 'facture_numero'> & { llc_factures: { numero: string | null } | null }
const versBudget = ({ llc_factures, ...b }: BudgetBrut): BudgetLlc => ({
  ...b,
  facture_numero: llc_factures?.numero ?? null,
  budget: Number(b.budget),
  commission_pct: Number(b.commission_pct),
  part_pct: Number(b.part_pct),
  taux: Number(b.taux),
  transaction_pct: Number(b.transaction_pct),
})

export async function listerBudgetsLlc(clientId: string): Promise<BudgetLlc[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_budgets').select(CHAMPS_BUDGET).eq('client_id', clientId).order('date', { ascending: false }).order('created_at', { ascending: false })
  if (error) throw new Error(`Lecture des budgets de la LLC : ${error.message}`)
  return (data as unknown as BudgetBrut[]).map(versBudget)
}

export async function lireBudgetLlc(id: string): Promise<BudgetLlc | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_budgets').select(CHAMPS_BUDGET).eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture du budget de la LLC : ${error.message}`)
  return data ? versBudget(data as unknown as BudgetBrut) : null
}

// Les budgets rattachés aux campagnes d'un client : id de la campagne Meta -> id du budget.
export async function liensBudgetsLlc(clientId: string): Promise<Map<string, string>> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_meta_campagnes').select('meta_campagne_id,budget_id').eq('client_id', clientId).not('budget_id', 'is', null)
  if (error) return new Map()
  return new Map(((data ?? []) as { meta_campagne_id: string; budget_id: string }[]).map((x) => [x.meta_campagne_id, x.budget_id]))
}
