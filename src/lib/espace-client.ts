import type { AccesPlateforme, Partenaires } from './acces'
import { createClient } from './supabase/server'
import type { Ad, Budget, Campagne, Client } from './types'

// Lectures de l'espace d'un client. Un compte client ne lit aucune table : il appelle les fonctions « espace_… »
// de la base, qui ne rendent que ce qui le concerne, sans coût, sans compte pub, sans taux ni marge.

export type MonEspace = {
  client: Pick<
    Client,
    'id' | 'type' | 'nom' | 'nif' | 'nis' | 'rc' | 'article_imposition' | 'contact' | 'adresse' | 'telephone' | 'email' | 'budget_ads' | 'voit_adsets' | 'plateformes' | 'tracking_ok_le'
  >
  agence: { nom: string; telephone: string; email: string; partenaires: Partenaires } | null
  acces: AccesPlateforme[]
}

// Le client connecté, son agence et où en sont ses accès. Rien si le compte n'est relié à aucun client.
export async function lireMonEspace(): Promise<MonEspace | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_moi')
  if (error) throw new Error(`Lecture de l’espace : ${error.message}`)
  return (data as MonEspace | null) ?? null
}

// Un budget vu par le client : en dinars, sans levier. La commission n'apparaît qu'une fois le budget ouvert.
export type BudgetClient = {
  id: string
  genre: Budget['genre']
  numero: string | null
  facture_numero: string | null
  date: string
  budget: number
  etat: Budget['etat']
  commission_pct: number | null
  cree_par_client: boolean
  refus_motif: string
  repondu_le: string | null
  termine_le: string | null
  // Budget consommé, au prix convenu.
  consomme: number
  // Bon de commande terminé : sa facture est faite.
  facturee: boolean
  // Budget payé d'avance : le jour du paiement de sa facture.
  paye_le: string | null
}
export type AdClient = { ordre: number; lien_type: Ad['lien_type']; lien_url: string; drive_url: string; creatif: Ad['creatif']; resultat: number | null }
export type AdSetClient = { ordre: number; ciblage: string; objectif_calcule: number | null; resultat: number | null; ads: AdClient[] }
// Une campagne vue par le client : son budget et ce qu'elle a consommé en dinars, son objectif et son résultat.
export type CampagneClient = {
  id: string
  budget_id: string
  ordre: number
  nom: string
  plateforme: string
  objectif: string
  zone: string
  etat: Campagne['etat']
  debut: string | null
  fin: string | null
  budget_da: number
  consomme_da: number
  objectif_calcule: number
  resultat: number
  // Rien si mon réglage « Ad sets et ads dans son espace » est sur « Cachés ».
  adsets: AdSetClient[] | null
}
export type DemandeClient = { id: string; texte: string; etat: 'envoyee' | 'traitee'; date: string; traitee_le: string | null }
export type MesAds = { budgets: BudgetClient[]; demandes: DemandeClient[]; campagnes: CampagneClient[] }

// Les budgets, les demandes et les campagnes du client connecté.
export async function lireMesAds(): Promise<MesAds> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_ads')
  if (error) throw new Error(`Lecture des campagnes : ${error.message}`)
  const ads = (data as MesAds | null) ?? { budgets: [], demandes: [], campagnes: [] }
  return {
    budgets: ads.budgets.map((b) => ({ ...b, budget: Number(b.budget), consomme: Number(b.consomme), commission_pct: b.commission_pct === null ? null : Number(b.commission_pct) })),
    demandes: ads.demandes,
    campagnes: ads.campagnes.map((c) => ({ ...c, budget_da: Number(c.budget_da), consomme_da: Number(c.consomme_da), resultat: Number(c.resultat) })),
  }
}

// Ce que le client lit pour l'état d'un budget et d'une campagne.
export const ETATS_BUDGET_CLIENT = (b: Pick<BudgetClient, 'etat' | 'facturee' | 'genre'>) =>
  b.etat === 'attente' ? 'En attente de validation' : b.etat === 'refuse' ? 'Refusé' : b.etat === 'ouvert' ? 'En cours' : b.genre === 'bc' && b.facturee ? 'Consommé et facturé' : 'Terminé'
export const nomBudgetClient = (b: Pick<BudgetClient, 'genre' | 'numero' | 'facture_numero'>) => (b.genre === 'bc' ? (b.numero ?? 'Bon de commande') : (b.facture_numero ?? 'Budget payé'))
