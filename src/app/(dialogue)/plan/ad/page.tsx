import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormAd } from '@/components/FormAd'
import { lireBudget, lireCampagne } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Ad' }

// Ajouter un ad à une campagne (?campagne=…, &adset=… pour le ranger tout de suite), ou modifier un ad (&id=…).
export default async function FicheAd({ searchParams }: { searchParams: Promise<{ campagne?: string | string[]; adset?: string | string[]; id?: string | string[]; apres?: string | string[] }> }) {
  const { campagne: campagneId, adset, id, apres } = await searchParams
  const campagne = typeof campagneId === 'string' ? await lireCampagne(campagneId) : null
  // Un ad se range dans un ad set : il en faut au moins un.
  if (!campagne || campagne.adsets.length === 0) notFound()
  const ad = typeof id === 'string' ? campagne.adsets.flatMap((a) => a.ads).find((a) => a.id === id) : undefined
  if (typeof id === 'string' && !ad) notFound()
  const budget = await lireBudget(campagne.budget_id)
  if (!budget) notFound()
  return <FormAd campagne={campagne} clientId={budget.client_id} ad={ad} adsetInitial={typeof adset === 'string' ? adset : undefined} retour={`/clients/${budget.client_id}/budgets/${budget.id}/detail`} apres={typeof apres === 'string' ? apres : undefined} />
}
