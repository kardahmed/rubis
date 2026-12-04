import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormAdSet } from '@/components/FormAdSet'
import { lireBudget, lireCampagne } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Ad set' }

// Ajouter un ad set à une campagne (?campagne=…), ou modifier un de ses ad sets (&id=…).
export default async function FicheAdSet({ searchParams }: { searchParams: Promise<{ campagne?: string | string[]; id?: string | string[] }> }) {
  const { campagne: campagneId, id } = await searchParams
  const campagne = typeof campagneId === 'string' ? await lireCampagne(campagneId) : null
  if (!campagne) notFound()
  const adset = typeof id === 'string' ? campagne.adsets.find((a) => a.id === id) : undefined
  if (typeof id === 'string' && !adset) notFound()
  const budget = await lireBudget(campagne.budget_id)
  if (!budget) notFound()
  return <FormAdSet campagne={campagne} adset={adset} retour={`/clients/${budget.client_id}/budgets/${budget.id}/detail`} />
}
