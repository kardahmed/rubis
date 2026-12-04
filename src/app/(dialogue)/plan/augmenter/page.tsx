import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormAugmenter } from '@/components/FormAugmenter'
import { nomBudget } from '@/lib/budgets'
import { lireBudget, lireClient } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Augmenter le budget' }

// Augmenter le budget d'un bon de commande ouvert (?budget=…).
export default async function AugmenterBudget({ searchParams }: { searchParams: Promise<{ budget?: string | string[] }> }) {
  const { budget: id } = await searchParams
  const budget = typeof id === 'string' ? await lireBudget(id) : null
  if (!budget || budget.genre !== 'bc' || budget.etat !== 'ouvert') notFound()
  const client = await lireClient(budget.client_id)
  return (
    <FormAugmenter
      id={budget.id}
      leviers={{ budget: budget.budget, commission_pct: budget.commission_pct, part_pct: budget.part_pct, taux: budget.taux, transaction_pct: budget.transaction_pct }}
      sous={`${nomBudget(budget)}, ${client?.nom ?? ''}.`}
      retour={`/clients/${budget.client_id}/budgets/${budget.id}/rentabilite`}
    />
  )
}
