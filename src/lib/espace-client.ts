import { cache } from 'react'
import type { AccesPlateforme, Partenaires } from './acces'
import { lireCaches, lireChoix, type ChoixColonnes } from './colonnes-client'
import type { Limites } from './ads'
import { typerDemande, type DemandePlan, type LigneHistorique } from './demandes-plan'
import { typerPlan, type CampagnePlan, type EtatPlan, type NiveauPlan, type PlanAgence } from './plan-agence'
import { createClient } from './supabase/server'
import { clientVu } from './vue-client'
import type { Ad, Budget, Campagne, Client, Devise, Ligne, ModePaiement } from './types'

// Lectures de l'espace d'un client. Un compte client ne lit aucune table : il appelle les fonctions « espace_… »
// de la base, qui ne rendent que ce qui le concerne, sans coût, sans compte pub, sans taux ni marge.

// Une lecture de l'espace : celle du client connecté ; dans la vue client de sa fiche (lib/vue-client), la même pour ce
// client, lue par moi avec espace_vue.
type Lecture = 'moi' | 'ads' | 'demandes' | 'devis' | 'factures' | 'abonnements' | 'emetteur' | 'evenements'
async function appelEspace(quoi: Lecture) {
  const supabase = await createClient()
  const vu = clientVu()
  return vu ? supabase.rpc('espace_vue', { p_client: vu, p_quoi: quoi }) : supabase.rpc(`espace_${quoi}`)
}

// Une société de son groupe, telle que ses documents l'écrivent (en-tête de ses devis et de ses factures).
export type SocieteEspace = Pick<Client, 'id' | 'type' | 'nom' | 'nif' | 'nis' | 'rc' | 'article_imposition' | 'contact' | 'adresse' | 'telephone' | 'email' | 'mode_paiement'>

export type MonEspace = {
  client: Pick<
    Client,
    'id' | 'type' | 'nom' | 'nif' | 'nis' | 'rc' | 'article_imposition' | 'contact' | 'adresse' | 'telephone' | 'email' | 'budget_ads' | 'voit_adsets' | 'plateformes' | 'tracking_ok_le'
  >
  agence: { nom: string; telephone: string; email: string; partenaires: Partenaires } | null
  acces: AccesPlateforme[]
  // Les colonnes qu'il a choisies pour le tableau de ses campagnes (rien : les colonnes de départ).
  colonnes: ChoixColonnes
  // Un seul espace par groupe (maquette validée le 21/12/2026) : son groupe et ses sociétés, lui d'abord. Rien sans groupe.
  groupe: { id: string; nom: string; societes: SocieteEspace[] } | null
  // L'équipe d'une agence (maquette validée le 27/12/2026) : le project manager connecté. Rien pour le propriétaire.
  membre: { id: string; nom: string } | null
}

// Le client connecté, son agence et où en sont ses accès. Rien si le compte n'est relié à aucun client.
// Lu une seule fois par affichage, même si le menu, les barres et la page le demandent.
export const lireMonEspace = cache(async (): Promise<MonEspace | null> => {
  const { data, error } = await appelEspace('moi')
  if (error) throw new Error(`Lecture de l’espace : ${error.message}`)
  const espace = (data as (Omit<MonEspace, 'colonnes' | 'groupe' | 'membre'> & { colonnes?: unknown; groupe?: MonEspace['groupe']; membre?: unknown }) | null) ?? null
  if (!espace) return null
  const groupe = espace.groupe && Array.isArray(espace.groupe.societes) ? espace.groupe : null
  const m = espace.membre as { id?: unknown; nom?: unknown } | null | undefined
  const membre = m && typeof m.id === 'string' && typeof m.nom === 'string' ? { id: m.id, nom: m.nom } : null
  return { ...espace, colonnes: lireChoix(espace.colonnes), groupe, membre }
})

// Un project manager de l'agence (pas le propriétaire de l'espace) : il ne voit que ses clients et leurs bons de commande.
export const estMembre = (e: Pick<MonEspace, 'membre'> | null) => Boolean(e?.membre)
// Le nom du propriétaire d'une agence : son contact, sinon le nom de l'agence.
export const nomProprietaire = (e: Pick<MonEspace, 'client'>) => (e.client.contact ?? '').trim() || e.client.nom

// Les sociétés de son espace, pour le filtre par société : celles de son groupe quand il en a plusieurs, sinon aucune.
export const societesDeLEspace = (e: Pick<MonEspace, 'groupe'> | null): SocieteEspace[] => (e?.groupe && e.groupe.societes.length > 1 ? e.groupe.societes : [])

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
  // Le devis d'où vient sa facture, quand il y en a un : il sert à chercher et à filtrer ses campagnes.
  devis_numero?: string | null
  // La société du groupe à qui est ce budget.
  societe_id?: string
  societe?: string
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
  // Le prix client de la campagne, en dinars par résultat (pour 1 000 impressions au CPM), quand je l'ai saisi
  // (maquettes validées le 29/12/2026) : il voit ce prix comme coût par résultat. Rien : il voit son coût réel.
  prix_client?: number | string | null
  // Rien si mon réglage « Ad sets et ads dans son espace » est sur « Cachés ».
  adsets: AdSetClient[] | null
  // Campagne suivie sur Meta : ses mesures (impressions, clics, vues…), celles que mes indicateurs autorisés demandent. Sinon rien.
  mesures?: Record<string, number | string | null> | null
  societe_id?: string
  societe?: string
}
export type DemandeClient = { id: string; texte: string; etat: 'envoyee' | 'preparee' | 'classee' | 'traitee'; date: string; traitee_le: string | null; campagne?: string | null; societe_id?: string; societe?: string }
// « indicateurs_caches » : les indicateurs que j'ai décochés pour ce client (fiche client, « Indicateurs dans son espace »).
export type MesAds = { budgets: BudgetClient[]; demandes: DemandeClient[]; campagnes: CampagneClient[]; indicateurs_caches: string[] }

export const versAds = (data: unknown): MesAds => {
  const ads = (data as MesAds | null) ?? { budgets: [], demandes: [], campagnes: [], indicateurs_caches: [] }
  return plafonneAuBudget({
    budgets: ads.budgets.map((b) => ({ ...b, budget: Number(b.budget), consomme: Number(b.consomme), commission_pct: b.commission_pct === null ? null : Number(b.commission_pct) })),
    demandes: ads.demandes,
    campagnes: ads.campagnes.map((c) => ({ ...c, budget_da: Number(c.budget_da), consomme_da: Number(c.consomme_da), resultat: Number(c.resultat) })),
    indicateurs_caches: lireCaches(ads.indicateurs_caches),
  })
}

// Le client voit le vrai consommé (Ahmad, 17/12/2026 : « il faut consommer réellement »), jamais plus que son budget : ce que
// j'accepte de dépenser en plus (jusqu'à 100 DA) reste chez moi. Le consommé du budget est plafonné en base ; si ses campagnes
// font davantage, elles sont ramenées à lui au prorata (l'écart d'arrondi va à la plus grosse).
export function plafonneAuBudget(ads: MesAds): MesAds {
  const campagnes = ads.campagnes.map((c) => ({ ...c }))
  for (const b of ads.budgets) {
    const siennes = campagnes.filter((c) => c.budget_id === b.id && c.consomme_da > 0)
    const total = siennes.reduce((s, c) => s + c.consomme_da, 0)
    if (b.consomme <= 0 || total <= b.consomme) continue
    for (const c of siennes) {
      const avant = c.consomme_da
      c.consomme_da = Math.round((avant * b.consomme) / total)
      // Une campagne terminée garde un budget égal à ce qu'elle a consommé.
      if (c.budget_da === avant) c.budget_da = c.consomme_da
    }
    const plusGrande = siennes.reduce((a, c) => (c.consomme_da > a.consomme_da ? c : a))
    const ecart = b.consomme - siennes.reduce((s, c) => s + c.consomme_da, 0)
    if (plusGrande.budget_da === plusGrande.consomme_da) plusGrande.budget_da += ecart
    plusGrande.consomme_da += ecart
  }
  return { ...ads, campagnes }
}

// Les Ads d'un de mes clients, comme il les voit (rapport de sa fiche) : la base vérifie qu'il est à moi.
export async function lireAdsDuClient(client: string): Promise<MesAds> {
  const supabase = await createClient()
  // Le rapport d'une fiche : les Ads de cette société seule, même dans un groupe (sans la lecture « ads_societe » en base : « ads »).
  const { data, error } = await supabase.rpc('espace_vue', { p_client: client, p_quoi: 'ads_societe' })
  if (error) throw new Error(`Lecture des campagnes : ${error.message}`)
  if (data === null) {
    const avant = await supabase.rpc('espace_vue', { p_client: client, p_quoi: 'ads' })
    if (avant.error) throw new Error(`Lecture des campagnes : ${avant.error.message}`)
    return versAds(avant.data)
  }
  return versAds(data)
}

// Les budgets, les demandes et les campagnes du client connecté.
export async function lireMesAds(): Promise<MesAds> {
  const { data, error } = await appelEspace('ads')
  if (error) throw new Error(`Lecture des campagnes : ${error.message}`)
  return versAds(data)
}

// ---------- Espace d'une agence ----------

// Un client de l'agence connectée, avec ce qu'elle voit dans « Mes clients ».
export type ClientDeLAgence = {
  id: string
  nom: string
  ajoute_le: string
  ajoute_par_agence: boolean
  acces: 'recus' | 'afaire'
  budgets: number
  actives: number
  // Sur ses bons de commande en cours, au prix de l'agence. Rien sans bon de commande en cours.
  depense: number | null
  dispo: number | null
  // Son project manager (rien : le propriétaire de l'agence).
  pm_id?: string | null
  pm_nom?: string | null
}
export async function lireMesClients(): Promise<ClientDeLAgence[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_agence_clients')
  if (error) throw new Error(`Lecture de vos clients : ${error.message}`)
  return ((data as ClientDeLAgence[] | null) ?? []).map((c) => ({ ...c, depense: c.depense === null ? null : Number(c.depense), dispo: c.dispo === null ? null : Number(c.dispo) }))
}

// L'équipe de l'agence, pour son propriétaire (maquette validée le 27/12/2026) : lui, puis ses project managers.
// Rien pour un project manager, ni tant que la base n'a pas l'équipe.
export type MembreEquipe = { id: string; nom: string; email: string; invite_le: string; connecte_le: string | null; clients: number }
export type Equipe = { proprietaire: Omit<MembreEquipe, 'id'>; membres: MembreEquipe[] }
export async function lireEquipe(): Promise<Equipe | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_equipe')
  if (error || !data || typeof data !== 'object') return null
  const d = data as { proprietaire?: Omit<MembreEquipe, 'id'>; membres?: MembreEquipe[] }
  if (!d.proprietaire) return null
  return {
    proprietaire: { ...d.proprietaire, clients: Number(d.proprietaire.clients ?? 0) },
    membres: (Array.isArray(d.membres) ? d.membres : []).map((m) => ({ ...m, clients: Number(m.clients ?? 0) })),
  }
}

// Un client de l'agence : ses réglages, ses plateformes demandées et où en sont ses accès. Rien s'il n'est pas à elle.
export type FicheClientAgence = {
  client: { id: string; nom: string; budget_ads: Client['budget_ads']; voit_adsets: Client['voit_adsets']; plateformes: string[]; tracking_ok_le: string | null; ajoute_le: string }
  acces: AccesPlateforme[]
}
export async function lireClientAgence(id: string): Promise<FicheClientAgence | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_agence_client', { p_client: id })
  if (error) throw new Error(`Lecture du client : ${error.message}`)
  return (data as FicheClientAgence | null) ?? null
}

// Les budgets, les demandes et les campagnes d'un client de l'agence.
export async function lireAdsClientAgence(id: string): Promise<MesAds> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_agence_ads', { p_client: id })
  if (error) throw new Error(`Lecture des campagnes : ${error.message}`)
  return versAds(data)
}

// ---------- Le plan média créé par l'agence ----------

// Un bon de commande d'un client de l'agence et son plan : ce qu'elle peut créer, les plateformes demandées, mes limites.
// Une fois le plan accepté : le lien et le créatif du premier ad de chaque campagne.
export type PlanDuBC = {
  niveau: Client['plan_agence']
  client: { id: string; nom: string; plateformes: string[] }
  bc: { id: string; genre: Budget['genre']; numero: string | null; date: string; budget: number; etat: Budget['etat']; repondu_le: string | null }
  limites: Limites
  // Les campagnes déjà dans le plan média de ce bon de commande.
  campagnes: number
  plan: PlanAgence | null
  liens: { campagne_id: string; lien_type: Ad['lien_type']; lien_url: string; drive_url: string; creatif: Ad['creatif'] }[]
}
export async function lirePlanBC(budgetId: string): Promise<PlanDuBC | null> {
  if (!/^[0-9a-f-]{36}$/i.test(budgetId)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_agence_plan', { p_budget: budgetId })
  if (error) throw new Error(`Lecture du plan média : ${error.message}`)
  const d = data as (Omit<PlanDuBC, 'plan'> & { plan: (Omit<PlanAgence, 'campagnes'> & { campagnes: unknown }) | null }) | null
  if (!d) return null
  return {
    ...d,
    client: { ...d.client, plateformes: Array.isArray(d.client.plateformes) ? d.client.plateformes : [] },
    bc: { ...d.bc, budget: Number(d.bc.budget) },
    limites: d.limites ?? {},
    campagnes: Number(d.campagnes),
    plan: d.plan ? { ...d.plan, campagnes: typerPlan(d.plan.campagnes) } : null,
    liens: d.liens ?? [],
  }
}

// Tous les plans de l'agence connectée, du plus récent au plus ancien.
export type PlanDeLAgence = { id: string; budget_id: string; client_id: string; client: string; bc: string | null; etat: EtatPlan; niveau: NiveauPlan; cree_le: string; campagnes: CampagnePlan[] }
export async function lirePlansAgence(): Promise<PlanDeLAgence[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_agence_plans')
  if (error) throw new Error(`Lecture de vos plans : ${error.message}`)
  return ((data as (Omit<PlanDeLAgence, 'campagnes'> & { campagnes: unknown })[] | null) ?? []).map((p) => ({ ...p, campagnes: typerPlan(p.campagnes) }))
}

// L'historique d'un plan, tel que l'agence le voit (sans mes lignes privées), et ses demandes avec leur réponse.
export async function lireHistoriqueAgence(budgetId: string): Promise<{ lignes: LigneHistorique[]; demandes: DemandePlan[] }> {
  if (!/^[0-9a-f-]{36}$/i.test(budgetId)) return { lignes: [], demandes: [] }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_agence_historique', { p_budget: budgetId })
  // Tant que la base n'a pas la fonction, le plan s'affiche sans historique.
  if (error || !data) return { lignes: [], demandes: [] }
  const d = data as { lignes: LigneHistorique[]; demandes: unknown[] }
  return { lignes: d.lignes ?? [], demandes: (d.demandes ?? []).map(typerDemande) }
}

// ---------- Notifications de l'agence (la cloche) ----------

export type NotificationAgence = { id: string; titre: string; detail: string; lien: string; nouvelle: boolean; le: string; client: string | null }
export async function lireNotifications(): Promise<NotificationAgence[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_notifications')
  if (error) return []
  return (data as NotificationAgence[] | null) ?? []
}
export async function compterNotifications(): Promise<number> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_notifications_non_lues')
  return error ? 0 : Number(data ?? 0)
}

// Ce que le client lit pour l'état d'un budget et d'une campagne.
export const ETATS_BUDGET_CLIENT = (b: Pick<BudgetClient, 'etat' | 'facturee' | 'genre'>) =>
  b.etat === 'attente' ? 'En attente de validation' : b.etat === 'refuse' ? 'Refusé' : b.etat === 'ouvert' ? 'En cours' : b.genre === 'bc' && b.facturee ? 'Consommé et facturé' : 'Terminé'
export const nomBudgetClient = (b: Pick<BudgetClient, 'genre' | 'numero' | 'facture_numero'>) => (b.genre === 'bc' ? (b.numero ?? 'Bon de commande') : (b.facture_numero ?? 'Budget payé'))

// ---------- Devis, factures, abonnements ----------

export type LigneClient = Omit<Ligne, 'service_id'>
// Un devis vu par le client : envoyé (à accepter), accepté ou refusé. Jamais un brouillon.
export type DevisClient = {
  id: string
  // Le plan du devis, tel qu'il est enregistré (lu avec lirePlan).
  plan?: unknown
  numero: string
  date: string
  valable_jusqu: string | null
  // En négociation : le client voit et peut accepter la dernière version envoyée, comme pour un devis envoyé.
  statut: 'envoye' | 'negociation' | 'accepte' | 'refuse'
  // Numéro de la dernière version envoyée (à partir de 2, il s'écrit sur le PDF).
  version?: number | null
  acompte_pct: number
  premiere_echeance: string | null
  mention_tva: string
  envoye_le: string | null
  repondu_le: string | null
  total: number
  // Remise sur le total : le sous-total des prestations et le montant de la remise (total = sous-total - remise).
  sous_total?: number
  remise_globale?: number
  remise_type?: 'pct' | 'da' | null
  remise_valeur?: number
  total_annuel: number
  lignes: LigneClient[]
  annuels: { nom: string; prix_an: number }[]
  // La société du groupe à qui est ce devis : son nom figure sur le PDF.
  societe?: SocieteEspace
}
export type FactureClient = {
  id: string
  numero: string
  objet: string
  date: string
  echeance: string
  mention_tva: string
  devis_id: string | null
  devis_numero: string | null
  tranche: number | null
  tranches: number | null
  total: number
  paye: number
  timbre: number
  reste: number
  avoir: number
  // Remise sur le total : le sous-total des lignes et le montant de la remise (total = sous-total - remise).
  sous_total?: number
  remise_globale?: number
  remise_type?: 'pct' | 'da' | null
  remise_valeur?: number
  mode_paiement: ModePaiement | null
  lignes: LigneClient[]
  paiements: { id: string; date: string; libelle: string; mode: ModePaiement; montant: number; timbre: number }[]
  avoirs: { numero: string; date: string; montant: number }[]
  // La société du groupe facturée : son nom figure sur le PDF.
  societe?: SocieteEspace
}
export type MesFactures = { mode_paiement: ModePaiement | null; factures: FactureClient[] }
// prix_da : le prix par an en DA (le client ne voit jamais de dollars) ; rien tant que mon taux du dollar n'est pas saisi.
export type AbonnementClient = { id: string; echeance: string; societe_id?: string; societe?: string; elements: { nom: string; devise: Devise; prix: number; prix_da: number | null }[] }
// Ce qui figure en tête et en pied de ses devis et de ses factures.
export type Emetteur = {
  nom: string
  activite: string
  adresse: string
  telephone: string
  email: string
  nif: string
  nin: string
  carte_numero: string
  article_imposition: string
  banque: string
  rib: string
  ordre_cheque: string
  mention_tva: string
  timbre_1: number
  timbre_2: number
  timbre_3: number
  logo: string
}

const enLigne = (l: LigneClient): LigneClient => ({ ...l, quantite: Number(l.quantite), remise_valeur: Number(l.remise_valeur) })

export async function lireMesDevis(): Promise<DevisClient[]> {
  const { data, error } = await appelEspace('devis')
  if (error) throw new Error(`Lecture des devis : ${error.message}`)
  return ((data as DevisClient[] | null) ?? []).map((d) => ({
    ...d,
    total: Number(d.total),
    total_annuel: Number(d.total_annuel),
    sous_total: Number(d.sous_total ?? d.total),
    remise_globale: Number(d.remise_globale ?? 0),
    remise_valeur: Number(d.remise_valeur ?? 0),
    lignes: d.lignes.map(enLigne),
  }))
}

export async function lireMesFactures(): Promise<MesFactures> {
  const { data, error } = await appelEspace('factures')
  if (error) throw new Error(`Lecture des factures : ${error.message}`)
  const lu = (data as MesFactures | null) ?? { mode_paiement: null, factures: [] }
  return {
    mode_paiement: lu.mode_paiement,
    factures: lu.factures.map((f) => ({
      ...f,
      total: Number(f.total),
      paye: Number(f.paye),
      timbre: Number(f.timbre),
      reste: Number(f.reste),
      avoir: Number(f.avoir),
      sous_total: Number(f.sous_total ?? f.total),
      remise_globale: Number(f.remise_globale ?? 0),
      remise_valeur: Number(f.remise_valeur ?? 0),
      lignes: f.lignes.map(enLigne),
    })),
  }
}

export async function lireMesAbonnements(): Promise<AbonnementClient[]> {
  const { data, error } = await appelEspace('abonnements')
  if (error) throw new Error(`Lecture des abonnements : ${error.message}`)
  return ((data as AbonnementClient[] | null) ?? []).map((a) => ({
    ...a,
    elements: a.elements.map((e) => ({ ...e, prix: Number(e.prix), prix_da: e.prix_da === null || e.prix_da === undefined ? (e.devise === 'USD' ? null : Math.round(Number(e.prix))) : Number(e.prix_da) })),
  }))
}

export async function lireEmetteur(): Promise<Emetteur | null> {
  const { data, error } = await appelEspace('emetteur')
  if (error) throw new Error(`Lecture de l’agence : ${error.message}`)
  return (data as Emetteur | null) ?? null
}

// Objet d'un devis : ses prestations, à la suite.
export const objetDevis = (d: Pick<DevisClient, 'lignes'>) => d.lignes.map((l) => l.designation).join(', ')
// Un devis envoyé dont la date de validité est passée ne s'accepte plus.
export const devisAAccepter = (d: Pick<DevisClient, 'statut'>) => d.statut === 'envoye' || d.statut === 'negociation'
export const devisExpire = (d: Pick<DevisClient, 'statut' | 'valable_jusqu'>, jour: string) => devisAAccepter(d) && Boolean(d.valable_jusqu) && (d.valable_jusqu as string) < jour

// Les demandes de campagne du client connecté, avec le nom de la campagne préparée.
export async function lireMesDemandes(): Promise<DemandeClient[]> {
  const { data, error } = await appelEspace('demandes')
  // Tant que la base n'a pas la fonction, les demandes viennent de la lecture des Ads.
  if (error) return (await lireMesAds()).demandes
  return (data as DemandeClient[] | null) ?? []
}

// ---------- Notifications de tous les clients (la cloche, maquette validée le 21/12/2026) ----------

// Ce qui s'est passé sur ses projets, ses factures, ses abonnements et ses campagnes, lu dans ses documents par la base.
// detail : le projet d'un livrable, la plateforme d'une campagne. L'échéance d'un abonnement tombe 30 jours après « le ».
// Une analyse validée (27/12/2026) : « titre » et « detail » disent sa période (premier jour, vide depuis le début ; dernier jour).
export type EvenementClient = {
  cle: string
  genre: 'livrable' | 'facture' | 'paiement' | 'abonnement' | 'resultats' | 'analyse'
  le: string
  titre: string
  detail: string | null
  societe: string | null
  montant: number | null
  lien: string
  nouvelle: boolean
}
const GENRES_EVENEMENT = ['livrable', 'facture', 'paiement', 'abonnement', 'resultats', 'analyse'] as const
export const lireMesEvenements = cache(async (): Promise<EvenementClient[]> => {
  const { data, error } = await appelEspace('evenements')
  // Tant que la base n'a pas la fonction : aucune notification.
  if (error || !Array.isArray(data)) return []
  return (data as Record<string, unknown>[]).flatMap((e) => {
    const genre = GENRES_EVENEMENT.find((g) => g === e.genre)
    if (!genre || typeof e.cle !== 'string') return []
    return [
      {
        cle: e.cle,
        genre,
        le: String(e.le ?? '').slice(0, 10),
        titre: String(e.titre ?? ''),
        detail: typeof e.detail === 'string' ? e.detail : null,
        societe: typeof e.societe === 'string' ? e.societe : null,
        montant: e.montant === null || e.montant === undefined ? null : Number(e.montant),
        lien: typeof e.lien === 'string' && /^\/espace(\/[\w/-]*)?$/.test(e.lien) ? e.lien : '/espace',
        nouvelle: e.nouvelle === true,
      },
    ]
  })
})

// Bas du menu : le client et son agence ; un espace de groupe, le groupe et ses sociétés (maquette validée le 21/12/2026).
export const identiteEspace = (espace: MonEspace | null): { nom: string; role?: string } => {
  // Une agence (maquette validée le 27/12/2026) : « Anis Hamidi, Propriétaire, META FRAME » ou « Yasmine Benali, Project manager, META FRAME ».
  if (espace?.client.type === 'agence') {
    return espace.membre ? { nom: espace.membre.nom, role: `Project manager, ${espace.client.nom}` } : { nom: nomProprietaire(espace), role: `Propriétaire, ${espace.client.nom}` }
  }
  const societes = societesDeLEspace(espace)
  return societes.length > 1 && espace?.groupe ? { nom: espace.groupe.nom, role: `${societes.length} sociétés, espace client` } : { nom: espace?.client.nom ?? '' }
}

// Les notifications non lues : celles de l'agence (sa cloche d'avant), sinon celles de son espace.
export async function nonLuesDe(espace: MonEspace | null): Promise<number> {
  if (!espace) return 0
  if (espace.client.type === 'agence') return compterNotifications()
  return (await lireMesEvenements()).filter((e) => e.nouvelle).length
}
