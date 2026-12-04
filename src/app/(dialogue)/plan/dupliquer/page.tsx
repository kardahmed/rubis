import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormDupliquer } from '@/components/FormDupliquer'
import { calculerBudget, nomBudget } from '@/lib/budgets'
import { lireBudget, lireClient, listerBudgetsOuverts, listerToutesCampagnes } from '@/lib/donnees'
import { usd } from '@/lib/format'

export const metadata: Metadata = { title: 'Dupliquer ce plan' }

// Dupliquer le plan média d'un budget (?budget=…) vers un autre budget ouvert.
export default async function DupliquerPlan({ searchParams }: { searchParams: Promise<{ budget?: string | string[] }> }) {
  const { budget: id } = await searchParams
  const source = typeof id === 'string' ? await lireBudget(id) : null
  if (!source) notFound()
  const [client, ouverts, campagnes] = await Promise.all([lireClient(source.client_id), listerBudgetsOuverts(), listerToutesCampagnes()])
  const duPlan = campagnes.filter((c) => c.budget_id === source.id).length
  const budgets = ouverts
    .filter((b) => b.id !== source.id)
    .map((b) => {
      const { dollars } = calculerBudget({ budget: b.budget, commission_pct: b.commission_pct, part_pct: b.part_pct, taux: b.taux, transaction_pct: b.transaction_pct })
      const reste = Math.round((dollars - campagnes.filter((c) => c.budget_id === b.id).reduce((s, c) => s + c.budget_usd, 0)) * 100) / 100
      return { id: b.id, reste, label: `${nomBudget(b)}, ${b.client_nom} : ${usd(Math.max(reste, 0))} à répartir` }
    })
    .filter((b) => b.reste > 0)
  return (
    <FormDupliquer
      source={source.id}
      sous={`${nomBudget(source)}, ${client?.nom ?? ''} : ${duPlan} ${duPlan > 1 ? 'campagnes' : 'campagne'}.`}
      budgets={budgets.map(({ id: budgetId, label }) => ({ id: budgetId, label }))}
      retour={`/clients/${source.client_id}/budgets/${source.id}`}
    />
  )
}
