import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { CampagnesBudgetLlc } from '@/components/CampagnesBudgetLlc'
import { liensBudgetsLlc, lireBudgetLlc, listerBudgetsLlc } from '@/lib/donnees-llc'
import { dollarsCampagneLlc, listerCampagnesClientLlc } from '@/lib/donnees-llc-campagnes'
import { usd } from '@/lib/format'
import { nomBudgetLlc } from '@/lib/llc'

export const metadata: Metadata = { title: 'Campagnes du budget' }

// Les campagnes attribuées au client, à rattacher à ce budget ; celles d'un autre de ses budgets disent lequel.
export default async function CampagnesDuBudgetLlc({ params }: { params: Promise<{ id: string; budget: string }> }) {
  const { id, budget: budgetId } = await params
  const budget = await lireBudgetLlc(budgetId)
  if (!budget || budget.client_id !== id) notFound()
  const [campagnes, liens, budgets] = await Promise.all([listerCampagnesClientLlc(id), liensBudgetsLlc(id), listerBudgetsLlc(id)])
  const nomDe = new Map(budgets.map((b) => [b.id, nomBudgetLlc(b)]))
  const choix = campagnes.map((c) => {
    const lie = liens.get(c.id)
    const dollars = dollarsCampagneLlc(c)
    return { id: c.id, nom: c.nom, depense: dollars === null ? '—' : usd(dollars), ailleurs: lie && lie !== budget.id ? (nomDe.get(lie) ?? '') : '', coche: lie === budget.id }
  })
  return <CampagnesBudgetLlc budgetId={budget.id} nom={nomBudgetLlc(budget)} clientId={id} choix={choix} />
}
