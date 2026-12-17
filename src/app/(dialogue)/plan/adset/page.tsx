import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormAdSet } from '@/components/FormAdSet'
import { calculerBudget, margeUsd } from '@/lib/budgets'
import { lireBudget, lireCampagne, listerCampagnes } from '@/lib/donnees'
import { audiencesDuClient } from '@/lib/donnees-audiences'

export const metadata: Metadata = { title: 'Ad set' }

// Ajouter un ad set à une campagne (?campagne=…), ou modifier un de ses ad sets (&id=…).
export default async function FicheAdSet({ searchParams }: { searchParams: Promise<{ campagne?: string | string[]; id?: string | string[]; apres?: string | string[] }> }) {
  const { campagne: campagneId, id, apres } = await searchParams
  const campagne = typeof campagneId === 'string' ? await lireCampagne(campagneId) : null
  if (!campagne) notFound()
  const adset = typeof id === 'string' ? campagne.adsets.find((a) => a.id === id) : undefined
  if (typeof id === 'string' && !adset) notFound()
  const budget = await lireBudget(campagne.budget_id)
  if (!budget) notFound()
  // Ce que cet ad set peut encore prendre : le bon de commande, moins les autres campagnes et les autres ad sets de celle-ci.
  const { dollars } = calculerBudget({ budget: budget.budget, commission_pct: budget.commission_pct, part_pct: budget.part_pct, taux: budget.taux, transaction_pct: budget.transaction_pct })
  const autres = (await listerCampagnes(budget.id)).filter((c) => c.id !== campagne.id).reduce((s, c) => s + c.budget_usd, 0)
  const freres = campagne.adsets.filter((a) => a.id !== adset?.id).reduce((s, a) => s + (a.budget_usd ?? 0), 0)
  const reste = Math.round((dollars - autres - freres) * 100) / 100
  const { audiences, ciblages } = campagne.plateforme === 'Meta' ? await audiencesDuClient(budget.client_id) : { audiences: [], ciblages: [] }
  return (
    <FormAdSet
      campagne={campagne}
      adset={adset}
      reste={reste}
      marge={margeUsd(budget.budget, dollars)}
      retour={`/clients/${budget.client_id}/budgets/${budget.id}/detail`}
      clientId={budget.client_id}
      audiences={audiences}
      ciblages={ciblages}
      apres={typeof apres === 'string' ? apres : undefined}
    />
  )
}
