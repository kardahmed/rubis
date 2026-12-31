// Transférer un client entre l'auto-entreprise et la LLC (spec B, 31/12/2026) : l'historique des transferts, et ce qui part
// avec lui ou reste là où c'est né, pour le dialogue de confirmation. Les critères sont ceux des fonctions de la base.
import { estIdentifiant } from './donnees'
import { createClient } from './supabase/server'

export type Transfert = { id: string; client_id: string; llc_client_id: string; sens: 'vers_llc' | 'vers_ae'; le: string }
export type LigneApercu = { label: string; detail: string }
export type Apercu = { partent: LigneApercu[]; restent: LigneApercu[] }

export async function listerTransferts(filtre: { client?: string; llc?: string }): Promise<Transfert[]> {
  const supabase = await createClient()
  let requete = supabase.from('transferts_clients').select('id,client_id,llc_client_id,sens,le').order('created_at', { ascending: false })
  if (filtre.client) requete = requete.eq('client_id', filtre.client)
  if (filtre.llc) requete = requete.eq('llc_client_id', filtre.llc)
  const { data, error } = await requete
  if (error) return []
  return (data ?? []) as Transfert[]
}

const fois = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`
const liste = (numeros: (string | null)[]) => numeros.filter(Boolean).join(', ')
const ajouter = (lignes: LigneApercu[], n: number, label: string, detail = '') => {
  if (n > 0) lignes.push({ label, detail })
}

// De l'auto-entreprise vers la LLC.
export async function apercuVersLlc(clientId: string): Promise<Apercu> {
  if (!estIdentifiant(clientId)) return { partent: [], restent: [] }
  const supabase = await createClient()
  const [devis, factures, budgets, campagnes, meta, tiktok, missions, abonnements] = await Promise.all([
    supabase.from('devis').select('id,numero').eq('client_id', clientId).order('date'),
    supabase.from('factures').select('id,numero,statut,devis_id').eq('client_id', clientId),
    supabase.from('budgets').select('id,genre,numero,etat').eq('client_id', clientId).order('date'),
    supabase.from('campagnes').select('budget_id').not('budget_id', 'is', null),
    supabase.from('meta_clients').select('meta_campagne_id').eq('client_id', clientId),
    supabase.from('tiktok_clients').select('client_id').eq('client_id', clientId),
    supabase.from('missions').select('id').eq('client_id', clientId),
    supabase.from('abonnements').select('id').eq('client_id', clientId),
  ])
  const lesFactures = (factures.data ?? []) as { id: string; numero: string | null; statut: string; devis_id: string | null }[]
  const facturesDe = new Set(lesFactures.filter((f) => f.statut === 'validee' && f.devis_id).map((f) => f.devis_id as string))
  const lesDevis = (devis.data ?? []) as { id: string; numero: string }[]
  const avecCampagnes = new Set(((campagnes.data ?? []) as { budget_id: string }[]).map((c) => c.budget_id))
  const lesBudgets = (budgets.data ?? []) as { id: string; genre: string; numero: string | null; etat: string }[]
  const bonsQuiPartent = lesBudgets.filter((b) => b.genre === 'bc' && (b.etat === 'ouvert' || b.etat === 'termine') && !avecCampagnes.has(b.id))
  const budgetsQuiRestent = lesBudgets.filter((b) => !bonsQuiPartent.includes(b))
  const devisQuiPartent = lesDevis.filter((d) => !facturesDe.has(d.id))
  const devisQuiRestent = lesDevis.filter((d) => facturesDe.has(d.id))
  const brouillons = lesFactures.filter((f) => f.statut === 'brouillon').length
  const emises = lesFactures.filter((f) => f.statut === 'validee')

  const partent: LigneApercu[] = []
  ajouter(partent, devisQuiPartent.length, fois(devisQuiPartent.length, 'devis', 'devis'), liste(devisQuiPartent.map((d) => d.numero)))
  ajouter(partent, bonsQuiPartent.length, fois(bonsQuiPartent.length, 'bon de commande', 'bons de commande'), liste(bonsQuiPartent.map((b) => b.numero)))
  ajouter(partent, brouillons, fois(brouillons, 'facture en brouillon', 'factures en brouillon'))
  ajouter(partent, (meta.data ?? []).length, fois((meta.data ?? []).length, 'campagne Meta attribuée', 'campagnes Meta attribuées'))
  ajouter(partent, (missions.data ?? []).length, fois((missions.data ?? []).length, 'projet', 'projets'))
  ajouter(partent, (abonnements.data ?? []).length, fois((abonnements.data ?? []).length, 'abonnement', 'abonnements'))
  const restent: LigneApercu[] = []
  ajouter(restent, emises.length, fois(emises.length, 'facture émise', 'factures émises'), liste(emises.map((f) => f.numero)))
  ajouter(restent, devisQuiRestent.length, fois(devisQuiRestent.length, 'devis facturé', 'devis facturés'), liste(devisQuiRestent.map((d) => d.numero)))
  ajouter(restent, budgetsQuiRestent.length, fois(budgetsQuiRestent.length, 'budget Ads avec campagnes ou payé d’avance', 'budgets Ads avec campagnes ou payés d’avance'), liste(budgetsQuiRestent.map((b) => b.numero)))
  ajouter(restent, (tiktok.data ?? []).length, fois((tiktok.data ?? []).length, 'campagne TikTok', 'campagnes TikTok'))
  return { partent, restent }
}

// De la LLC vers l'auto-entreprise.
export async function apercuVersAe(llcClientId: string): Promise<Apercu> {
  if (!estIdentifiant(llcClientId)) return { partent: [], restent: [] }
  const supabase = await createClient()
  const [devis, factures, budgets, campagnes, missions, abonnements, paire] = await Promise.all([
    supabase.from('llc_devis').select('id,numero,facture_id').eq('client_id', llcClientId).order('date'),
    supabase.from('llc_factures').select('id,numero,statut').eq('client_id', llcClientId),
    supabase.from('llc_budgets').select('id,genre,numero').eq('client_id', llcClientId).order('date'),
    supabase.from('llc_meta_campagnes').select('meta_campagne_id,budget_id').eq('client_id', llcClientId),
    supabase.from('missions').select('id').eq('llc_client_id', llcClientId),
    supabase.from('llc_abonnements').select('id').eq('client_id', llcClientId),
    supabase.from('transferts_clients').select('clients(budget_ads)').eq('llc_client_id', llcClientId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  // Sa fiche de l'auto-entreprise, s'il en vient, garde son mode « Budget Ads » : ses bons de commande ne la rejoignent que si
  // elle est en mode « Bon de commande ». Une fiche nouvelle prend ce mode.
  const lien = (paire.data as { clients: { budget_ads: string } | { budget_ads: string }[] | null } | null)?.clients
  const mode = Array.isArray(lien) ? lien[0]?.budget_ads : lien?.budget_ads
  const bonsAcceptes = !mode || mode === 'bc'
  const lesFactures = (factures.data ?? []) as { id: string; numero: string | null; statut: string }[]
  const brouillons = new Set(lesFactures.filter((f) => f.statut === 'brouillon').map((f) => f.id))
  const lesDevis = (devis.data ?? []) as { id: string; numero: string | null; facture_id: string | null }[]
  const devisQuiPartent = lesDevis.filter((d) => !d.facture_id || brouillons.has(d.facture_id))
  const devisQuiRestent = lesDevis.filter((d) => !devisQuiPartent.includes(d))
  const lesCampagnes = (campagnes.data ?? []) as { meta_campagne_id: string; budget_id: string | null }[]
  const avecCampagnes = new Set(lesCampagnes.filter((c) => c.budget_id).map((c) => c.budget_id as string))
  const lesBudgets = (budgets.data ?? []) as { id: string; genre: string; numero: string | null }[]
  const bonsQuiPartent = bonsAcceptes ? lesBudgets.filter((b) => b.genre === 'bc' && !avecCampagnes.has(b.id)) : []
  const budgetsQuiRestent = lesBudgets.filter((b) => !bonsQuiPartent.includes(b))
  const emises = lesFactures.filter((f) => f.statut === 'validee')
  const campagnesQuiPartent = lesCampagnes.filter((c) => !c.budget_id).length

  const partent: LigneApercu[] = []
  ajouter(partent, devisQuiPartent.length, fois(devisQuiPartent.length, 'devis', 'devis'), liste(devisQuiPartent.map((d) => d.numero ?? 'Brouillon')))
  ajouter(partent, bonsQuiPartent.length, fois(bonsQuiPartent.length, 'bon de commande', 'bons de commande'), liste(bonsQuiPartent.map((b) => b.numero)))
  ajouter(partent, brouillons.size, fois(brouillons.size, 'facture en brouillon', 'factures en brouillon'))
  ajouter(partent, campagnesQuiPartent, fois(campagnesQuiPartent, 'campagne Meta attribuée', 'campagnes Meta attribuées'))
  ajouter(partent, (missions.data ?? []).length, fois((missions.data ?? []).length, 'projet', 'projets'))
  ajouter(partent, (abonnements.data ?? []).length, fois((abonnements.data ?? []).length, 'abonnement', 'abonnements'))
  const restent: LigneApercu[] = []
  ajouter(restent, emises.length, fois(emises.length, 'facture émise', 'factures émises'), liste(emises.map((f) => f.numero)))
  ajouter(restent, devisQuiRestent.length, fois(devisQuiRestent.length, 'devis facturé', 'devis facturés'), liste(devisQuiRestent.map((d) => d.numero)))
  ajouter(
    restent,
    budgetsQuiRestent.length,
    bonsAcceptes
      ? fois(budgetsQuiRestent.length, 'budget Ads avec campagnes ou payé d’avance', 'budgets Ads avec campagnes ou payés d’avance')
      : fois(budgetsQuiRestent.length, 'budget Ads (sa fiche n’est pas en mode « Bon de commande »)', 'budgets Ads (sa fiche n’est pas en mode « Bon de commande »)'),
    liste(budgetsQuiRestent.map((b) => b.numero ?? 'Payé d’avance')),
  )
  return { partent, restent }
}
