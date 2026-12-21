import { cache } from 'react'
import { composerCarte, lireCarteLue, type Carte } from './carte'
import { estIdentifiant } from './donnees'
import { lireQuiRepondLu } from './donnees-qui-repond'
import { nomBudgetClient, type BudgetClient, type MesAds } from './espace-client'
import { createClient } from './supabase/server'

// La carte animée de la page Ads (maquette validée le 21/12/2026) : le ciblage du budget (fonction carte_ciblage, migration
// 20261221190000) et « Qui répond le mieux ». La base vérifie qui lit : moi, le client et son groupe, ou son agence.
// Tant que la migration n'est pas passée, la carte montre ce que « Qui répond le mieux » sait déjà (wilayas, âge, heures).
const lireCiblage = cache(async (budgetId: string) => {
  if (!estIdentifiant(budgetId)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('carte_ciblage', { p_budget: budgetId })
  if (error || !data) return null
  return lireCarteLue(data)
})

export async function lireCarte(budget: BudgetClient, ads: MesAds): Promise<Carte | null> {
  const [ciblage, qui] = await Promise.all([lireCiblage(budget.id), lireQuiRepondLu(budget.id)])
  return composerCarte(ciblage, qui, ads, budget, nomBudgetClient(budget))
}
