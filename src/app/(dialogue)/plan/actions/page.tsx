import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormActionsCampagne } from '@/components/FormActionsCampagne'
import { nomBudget } from '@/lib/budgets'
import { lireBudget, lireCampagne, lireClient } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Actions sur la campagne' }

export default async function ActionsCampagne({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const { id } = await searchParams
  const campagne = typeof id === 'string' ? await lireCampagne(id) : null
  if (!campagne) notFound()
  const budget = await lireBudget(campagne.budget_id)
  if (!budget) notFound()
  const client = await lireClient(budget.client_id)
  return (
    <FormActionsCampagne
      campagne={campagne}
      sous={`${campagne.objectif}, ${client?.nom ?? ''}, ${nomBudget(budget)}.`}
      retour={`/clients/${budget.client_id}/budgets/${budget.id}`}
    />
  )
}
