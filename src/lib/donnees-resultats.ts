import { estIdentifiant } from './donnees'
import type { MoisReel, ResultatsReels } from './resultats-reels'
import { createClient } from './supabase/server'

// Résultats réels (ligne 8) : la base dit qui lit (moi, ou le client dans son espace) et ne rend au client ni dollars ni coûts.
// Null : ce budget n'est pas à la personne connectée, ou la base n'a pas encore la fonction.
export async function lireResultatsReels(budgetId: string): Promise<ResultatsReels | null> {
  if (!estIdentifiant(budgetId)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('resultats_du_budget', { p_budget: budgetId })
  if (error || !data) return null
  const lu = data as { qui: 'moi' | 'client'; budget: number; mois: (Omit<MoisReel, 'dollars' | 'consomme' | 'resultats' | 'chiffre_affaires'> & { dollars: number | string | null; consomme: number | string; resultats: number | string | null; chiffre_affaires: number | string | null })[] }
  const nombre = (v: number | string | null) => (v === null ? null : Number(v))
  return {
    qui: lu.qui,
    budget: Number(lu.budget),
    mois: (lu.mois ?? []).map((m) => ({ ...m, mois: String(m.mois).slice(0, 10), dollars: nombre(m.dollars), consomme: Number(m.consomme), resultats: nombre(m.resultats), chiffre_affaires: nombre(m.chiffre_affaires), resultat_type: m.resultat_type ?? '' })),
  }
}
