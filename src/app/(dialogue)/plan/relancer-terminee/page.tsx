import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormRelancerTerminee } from '@/components/FormRelancerTerminee'
import { clientEtBudget, depenseDe, nomCampagne, resultatDe } from '@/lib/ads'
import { calculerBudget, margeUsd, nomBudget } from '@/lib/budgets'
import { aujourdhui } from '@/lib/calculs'
import { lireBudget, lireCampagne, lireClient, listerCampagnes } from '@/lib/donnees'
import { nombre, usd } from '@/lib/format'

export const metadata: Metadata = { title: 'Relancer la campagne' }

// Relancer une campagne terminée (?id=…), depuis Media planning.
export default async function Relancer({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const { id } = await searchParams
  const campagne = typeof id === 'string' ? await lireCampagne(id) : null
  if (!campagne || campagne.etat !== 'terminee') notFound()
  const [budget, campagnes] = await Promise.all([lireBudget(campagne.budget_id), listerCampagnes(campagne.budget_id)])
  if (!budget) notFound()
  const client = await lireClient(budget.client_id)
  const { dollars } = calculerBudget({ budget: budget.budget, commission_pct: budget.commission_pct, part_pct: budget.part_pct, taux: budget.taux, transaction_pct: budget.transaction_pct })
  const reste = Math.max(0, Math.round((dollars - campagnes.reduce((s, c) => s + c.budget_usd, 0)) * 100) / 100)
  const jour = aujourdhui()
  const ordre = Math.max(0, ...campagnes.map((c) => c.ordre)) + 1
  return (
    <FormRelancerTerminee
      id={campagne.id}
      ancienne={campagne.nom}
      resume={`${usd(depenseDe(campagne))} dépensés · ${nombre(resultatDe(campagne))} résultats`}
      nouvelle={nomCampagne(clientEtBudget(client?.nom ?? '', nomBudget(budget)), jour, campagne.plateforme, campagne.objectif, ordre)}
      reste={reste}
      marge={margeUsd(budget.budget, dollars)}
      adsets={[...campagne.adsets.map((a) => `Ad set ${a.ordre}${a.ciblage ? ` · ${a.ciblage}` : ''} · ${a.ads.length} ad${a.ads.length > 1 ? 's' : ''}`), `${campagne.plateforme}, ${campagne.objectif}, même compte pub`]}
      aujourdhui={jour}
    />
  )
}
