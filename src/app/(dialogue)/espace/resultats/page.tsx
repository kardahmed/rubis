import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { saisirMesResultats } from '@/app/(espace)/espace/actions'
import { FormResultats } from '@/components/FormResultats'
import { aujourdhui } from '@/lib/calculs'
import { lireResultatsReels } from '@/lib/donnees-resultats'
import { lireMesAds, lireMonEspace, nomBudgetClient } from '@/lib/espace-client'
import { moisSaisissables } from '@/lib/resultats-reels'

export const metadata: Metadata = { title: 'Vos résultats du mois' }

// Le client saisit ses rendez-vous, ses ventes et son chiffre d'affaires du mois (ligne 8, maquette validée le 15/12/2026) :
// ?budget=… dit le bon de commande. Il voit le budget consommé, le coût par vente et le retour ; jamais mes comptes pub ni mes coûts.
export default async function VosResultats({ searchParams }: { searchParams?: Promise<{ budget?: string | string[]; mois?: string | string[] }> }) {
  const sp = (await searchParams) ?? {}
  const budgetId = typeof sp.budget === 'string' ? sp.budget : ''
  const [espace, ads, r] = await Promise.all([lireMonEspace(), lireMesAds(), lireResultatsReels(budgetId)])
  const budget = ads.budgets.find((b) => b.id === budgetId)
  if (!espace || !budget || !r || r.qui !== 'client') notFound()
  const mois = moisSaisissables(r.mois, aujourdhui())
  const voulu = typeof sp.mois === 'string' ? sp.mois : ''
  const nom = nomBudgetClient(budget)
  return (
    <FormResultats
      action={saisirMesResultats}
      vous
      budget={{ id: budget.id, nom: budget.genre === 'bc' ? `Bon de commande ${nom.replace(/^BC\s*/i, '')}` : `Budget ${nom}` }}
      mois={mois}
      choisi={mois.some((m) => m.mois === voulu) ? voulu : mois[0].mois}
      retour="/espace/ads"
    />
  )
}
