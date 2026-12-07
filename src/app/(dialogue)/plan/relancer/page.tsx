import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormRelancer } from '@/components/FormRelancer'
import { clientEtBudget, depenseDe, resultatDe, trimestreDe } from '@/lib/ads'
import { nomBudget } from '@/lib/budgets'
import { aujourdhui } from '@/lib/calculs'
import { lireBudget, lireCampagne, lireClient, listerCampagnes, listerComptesPub, listerCouts } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Arrêter et relancer' }

export default async function Relancer({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const { id } = await searchParams
  const campagne = typeof id === 'string' ? await lireCampagne(id) : null
  if (!campagne || (campagne.etat !== 'encours' && campagne.etat !== 'pause')) notFound()
  const budget = await lireBudget(campagne.budget_id)
  if (!budget) notFound()
  const jour = aujourdhui()
  const [client, campagnes, comptes, couts] = await Promise.all([lireClient(budget.client_id), listerCampagnes(budget.id), listerComptesPub(), listerCouts(trimestreDe(jour))])
  return (
    <FormRelancer
      campagne={campagne}
      sous={`${campagne.objectif}, ${client?.nom ?? ''}, ${nomBudget(budget)}.`}
      retour={`/clients/${budget.client_id}/budgets/${budget.id}`}
      depense={depenseDe(campagne)}
      resultat={resultatDe(campagne)}
      budget={{ nom: clientEtBudget(client?.nom ?? '', nomBudget(budget)), ordre: Math.max(0, ...campagnes.map((c) => c.ordre)) + 1 }}
      jour={jour}
      comptes={comptes.filter((c) => !c.client_id)}
      couts={couts}
    />
  )
}
