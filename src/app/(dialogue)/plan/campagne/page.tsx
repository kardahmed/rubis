import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormCampagne } from '@/components/FormCampagne'
import { trimestreDe } from '@/lib/ads'
import { calculerBudget, nomBudget } from '@/lib/budgets'
import { aujourdhui } from '@/lib/calculs'
import { lireBudget, lireCampagne, lireDemande, listerCampagnes, listerComptesPub, listerCouts } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Campagne' }

// Ajouter une campagne à un budget (?budget=…), ou modifier une campagne (?id=…).
export default async function FicheCampagne({ searchParams }: { searchParams: Promise<{ budget?: string | string[]; id?: string | string[]; demande?: string | string[] }> }) {
  const { budget: budgetId, id, demande: demandeId } = await searchParams
  const campagne = typeof id === 'string' ? await lireCampagne(id) : null
  if (typeof id === 'string' && !campagne) notFound()
  const budget = await lireBudget(campagne?.budget_id ?? (typeof budgetId === 'string' ? budgetId : ''))
  if (!budget || budget.etat !== 'ouvert') notFound()
  const demande = !campagne && typeof demandeId === 'string' ? await lireDemande(demandeId) : null
  const [campagnes, comptes, couts] = await Promise.all([listerCampagnes(budget.id), listerComptesPub(), listerCouts(trimestreDe(aujourdhui()))])
  const { dollars } = calculerBudget({ budget: budget.budget, commission_pct: budget.commission_pct, part_pct: budget.part_pct, taux: budget.taux, transaction_pct: budget.transaction_pct })
  const reste = Math.round((dollars - campagnes.filter((c) => c.id !== campagne?.id).reduce((s, c) => s + c.budget_usd, 0)) * 100) / 100
  return (
    <FormCampagne
      budget={{ id: budget.id, nom: nomBudget(budget), date: campagne?.nom.split('_')[1] ?? aujourdhui(), reste, retour: `/clients/${budget.client_id}/budgets/${budget.id}` }}
      comptes={comptes.filter((c) => !c.client_id)}
      couts={couts}
      campagne={campagne ?? undefined}
      demande={demande && demande.client_id === budget.client_id && demande.etat === 'envoyee' ? demande : undefined}
      ordre={Math.max(0, ...campagnes.map((c) => c.ordre)) + 1}
    />
  )
}
