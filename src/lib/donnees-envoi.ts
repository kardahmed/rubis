import { aujourdhui, joursEntre } from './calculs'
import { lireConnexionMeta } from './donnees-meta'
import { derniersTaux, listerPeriodesTaux } from './meta-taux'
import { createClient } from './supabase/server'

// Ce qu'il faut pour envoyer une campagne du plan à Meta : la campagne et ses ad sets, son bon de commande,
// le compte de Meta relié à son compte pub de Rubis, les pages données à Rubis, et le taux du jour de la devise du compte.

export type AdSetDuPlan = { id: string; ordre: number; ciblage: string; audience?: unknown; placements?: unknown; budget_usd: number | null; meta_adset_id: string | null }
export type CampagneDuPlan = {
  id: string
  budget_id: string
  nom: string
  plateforme: string
  objectif: string
  lieu?: string
  zone: string
  compte_id: string
  mode: 'cbo' | 'abo'
  budget_usd: number
  debut: string | null
  fin: string | null
  etat: string
  meta_campagne_id: string | null
  meta_envoyee_le: string | null
  meta_publiee_le: string | null
  adsets: AdSetDuPlan[]
}
export type ContexteEnvoi = {
  campagne: CampagneDuPlan
  client: { id: string; nom: string }
  budget: { id: string; numero: string | null; facture_numero: string | null; genre: string }
  compte: { id: string; nom: string; devise: string } | null
  pages: { id: string; nom: string }[]
  // Ce que vaut une unité de la devise du compte en dollars aujourd'hui : mon taux de la période, sinon le marché.
  valeur: number | null
  // Les jours prévus (du début à la fin, les deux compris), s'il y a une fin prévue.
  jours: number | null
  connecte: boolean
}

export async function lireContexteEnvoi(id: string): Promise<ContexteEnvoi | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('campagnes')
    .select('id,budget_id,nom,plateforme,objectif,lieu,zone,compte_id,mode,budget_usd,debut,fin,etat,meta_campagne_id,meta_envoyee_le,meta_publiee_le,adsets(id,ordre,ciblage,audience,placements,budget_usd,meta_adset_id)')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(`Lecture de la campagne : ${error.message}`)
  if (!data) return null
  const campagne = { ...(data as unknown as CampagneDuPlan), budget_usd: Number((data as { budget_usd: number }).budget_usd) }
  campagne.adsets = (campagne.adsets ?? []).map((s) => ({ ...s, budget_usd: s.budget_usd === null ? null : Number(s.budget_usd) })).sort((a, b) => a.ordre - b.ordre)
  const [budget, compte, pages, connexion] = await Promise.all([
    supabase.from('budgets').select('id,numero,genre,client_id,factures!budgets_facture_id_fkey(numero)').eq('id', campagne.budget_id).maybeSingle(),
    supabase.from('meta_comptes').select('id,nom,devise').eq('compte_pub_id', campagne.compte_id).eq('lu', true).maybeSingle(),
    supabase.from('meta_pages').select('id,nom').eq('donnee', true).order('nom'),
    lireConnexionMeta(),
  ])
  if (budget.error) throw new Error(`Lecture du bon de commande : ${budget.error.message}`)
  if (!budget.data) return null
  const brut = budget.data as unknown as { id: string; numero: string | null; genre: string; client_id: string; factures: { numero: string } | null }
  const b = { ...brut, facture_numero: brut.factures?.numero ?? null }
  const { data: client, error: e2 } = await supabase.from('clients').select('id,nom').eq('id', b.client_id).maybeSingle()
  if (e2) throw new Error(`Lecture du client : ${e2.message}`)
  if (!client) return null
  const duCompte = (compte.data as { id: string; nom: string; devise: string } | null) ?? null
  let valeur: number | null = null
  if (duCompte) {
    if (duCompte.devise === 'USD') valeur = 1
    else {
      const [periodes, marche] = await Promise.all([listerPeriodesTaux(), derniersTaux([duCompte.devise])])
      const aujourdhuiIso = aujourdhui()
      valeur = periodes.find((p) => p.devise === duCompte.devise && p.depuis <= aujourdhuiIso)?.valeur_dollar ?? marche.get(duCompte.devise)?.valeur_dollar ?? null
    }
  }
  return {
    campagne,
    client: client as { id: string; nom: string },
    budget: { id: b.id, numero: b.numero, facture_numero: b.facture_numero, genre: b.genre },
    compte: duCompte,
    pages: (pages.data ?? []) as { id: string; nom: string }[],
    valeur,
    jours: campagne.debut && campagne.fin ? joursEntre(campagne.debut, campagne.fin) + 1 : null,
    connecte: !!connexion,
  }
}

// Le budget par jour proposé, dans la devise du compte : le budget prévu, réparti sur les jours prévus.
export const budgetParJour = (dollars: number | null, jours: number | null, valeur: number | null) =>
  dollars && jours && jours > 0 && valeur ? Math.round((dollars / jours / valeur) * 100) / 100 : null
