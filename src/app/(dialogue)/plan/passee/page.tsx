import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormCampagnePassee } from '@/components/FormCampagnePassee'
import { clientEtBudget } from '@/lib/ads'
import { calculerBudget, nomBudget } from '@/lib/budgets'
import { aujourdhui } from '@/lib/calculs'
import { lireBudget, lireClient, listerCampagnes, listerComptesPub } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Campagne déjà terminée' }

// Ajouter à un budget (?budget=…) une campagne déjà terminée, qui a tourné sans passer par Rubis sur une plateforme qu'il ne
// lit pas (TikTok, Snapchat, Google…). Maquette validée le 17/12/2026.
export default async function CampagnePassee({ searchParams }: { searchParams: Promise<{ budget?: string | string[] }> }) {
  const { budget: budgetId } = await searchParams
  const budget = await lireBudget(typeof budgetId === 'string' ? budgetId : '')
  if (!budget || budget.etat !== 'ouvert') notFound()
  const [client, campagnes, comptes] = await Promise.all([lireClient(budget.client_id), listerCampagnes(budget.id), listerComptesPub()])
  const { dollars } = calculerBudget({ budget: budget.budget, commission_pct: budget.commission_pct, part_pct: budget.part_pct, taux: budget.taux, transaction_pct: budget.transaction_pct })
  const reste = Math.round((dollars - campagnes.reduce((s, c) => s + c.budget_usd, 0)) * 100) / 100
  return (
    <FormCampagnePassee
      budget={{
        id: budget.id,
        nom: [nomBudget(budget), client?.nom].filter(Boolean).join(', '),
        prefixe: clientEtBudget(client?.nom ?? '', nomBudget(budget)),
        reste,
        retour: `/clients/${budget.client_id}/budgets/${budget.id}`,
      }}
      // Mes comptes hors Meta, encore ouverts, et qui ne sont pas le compte d'un client.
      comptes={comptes.filter((c) => c.plateforme !== 'Meta' && !c.ferme_le && !c.client_id)}
      ordre={Math.max(0, ...campagnes.map((c) => c.ordre)) + 1}
      aujourdhui={aujourdhui()}
    />
  )
}
