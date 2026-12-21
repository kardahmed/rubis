import { cache } from 'react'
import { estIdentifiant } from './donnees'
import { composer, type QuiRepond, type QuiRepondLu } from './qui-repond'
import { createClient } from './supabase/server'

// « Qui répond le mieux » (ligne 9) : la base dit qui lit (moi, ou le client dans son espace) et ne rend que des nombres de résultats.
// Null : rien à montrer, ce budget n'est pas à la personne connectée, ou la base n'a pas encore la fonction.
// Lu une seule fois par affichage : la carte de la page Ads (lib/carte) s'en sert aussi.
export const lireQuiRepondLu = cache(async (budgetId: string): Promise<QuiRepondLu | null> => {
  if (!estIdentifiant(budgetId)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('qui_repond', { p_budget: budgetId })
  if (error || !data) return null
  const lu = data as QuiRepondLu
  const paires = <T extends string | number>(l: [T, number | string][] | null) => (l ?? []).map(([cle, n]) => [cle, Number(n)] as [T, number])
  return {
    ...lu,
    total: Number(lu.total),
    genres: Number(lu.genres),
    pubs: Number(lu.pubs),
    pubs_total: Number(lu.pubs_total),
    age_genre: paires(lu.age_genre),
    regions: paires(lu.regions),
    regions_clics: paires(lu.regions_clics ?? null),
    heures: paires(lu.heures),
    meilleur: lu.meilleur ? { ...lu.meilleur, resultats: Number(lu.meilleur.resultats), plateformes: (lu.meilleur.plateformes ?? []).map(([p, r, vues]) => [String(p), Number(r), Number(vues)] as [string, number, number]) } : null,
  }
})

export async function lireQuiRepond(budgetId: string): Promise<QuiRepond | null> {
  const lu = await lireQuiRepondLu(budgetId)
  return lu ? composer(lu) : null
}
