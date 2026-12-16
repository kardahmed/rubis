import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { saisirResultats } from '@/app/(app)/ads/actions'
import { FormResultats } from '@/components/FormResultats'
import { nomBudget } from '@/lib/budgets'
import { aujourdhui } from '@/lib/calculs'
import { lireBudget, lireClient } from '@/lib/donnees'
import { lireResultatsReels } from '@/lib/donnees-resultats'
import { moisSaisissables } from '@/lib/resultats-reels'

export const metadata: Metadata = { title: 'Résultats du mois' }

// Saisir les résultats réels d'un mois (ligne 8, maquette validée le 15/12/2026) : ?mois=2026-12-01 ouvre ce mois-là.
export default async function SaisirResultats({ params, searchParams }: { params: Promise<{ id: string; budget: string }>; searchParams?: Promise<{ mois?: string | string[] }> }) {
  const { id, budget: budgetId } = await params
  const sp = (await searchParams) ?? {}
  const [client, budget, r] = await Promise.all([lireClient(id), lireBudget(budgetId), lireResultatsReels(budgetId)])
  if (!client || !budget || budget.client_id !== client.id || !r || r.qui !== 'moi') notFound()
  const mois = moisSaisissables(r.mois, aujourdhui())
  const voulu = typeof sp.mois === 'string' ? sp.mois : ''
  return (
    <FormResultats
      action={saisirResultats}
      vous={false}
      budget={{ id: budget.id, nom: nomBudget(budget), client_id: client.id, client: client.nom }}
      mois={mois}
      choisi={mois.some((m) => m.mois === voulu) ? voulu : mois[0].mois}
      retour={`/clients/${client.id}/budgets/${budget.id}`}
    />
  )
}
