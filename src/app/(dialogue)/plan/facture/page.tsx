import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormFactureBudget } from '@/components/FormFactureBudget'
import { depenseDe } from '@/lib/ads'
import { calculDe, consomme, nomBudget } from '@/lib/budgets'
import { dateFr } from '@/lib/calculs'
import { lireBudget, lireClient, lireFactureBreve, listerCampagnes, listerFacturesLibres } from '@/lib/donnees'
import { da, taux } from '@/lib/format'

export const metadata: Metadata = { title: 'Relier la facture' }

// Relier un bon de commande terminé (?budget=…) à la facture qui le règle.
export default async function FactureDuBudget({ searchParams }: { searchParams: Promise<{ budget?: string | string[] }> }) {
  const { budget: id } = await searchParams
  const budget = typeof id === 'string' ? await lireBudget(id) : null
  if (!budget || budget.genre !== 'bc' || budget.etat !== 'termine') notFound()
  const [client, campagnes, libres, reliee] = await Promise.all([
    lireClient(budget.client_id),
    listerCampagnes(budget.id),
    listerFacturesLibres(budget.client_id),
    lireFactureBreve(budget.facture_fin_id),
  ])
  const utilise = consomme(budget.budget, calculDe(budget).dollars, campagnes.reduce((s, c) => s + depenseDe(c), 0))
  const commission = Math.round((utilise * budget.commission_pct) / 100)
  return (
    <FormFactureBudget
      id={budget.id}
      sous={`${nomBudget(budget)}, ${client?.nom ?? ''}.`}
      aFacturer={`${da(utilise + commission)} : budget consommé ${da(utilise)}, commission ${taux(budget.commission_pct)}\u00A0%`}
      factures={libres.map((f) => ({ id: f.id, label: `${f.numero} du ${dateFr(f.date)}, ${da(f.total)}` }))}
      reliee={reliee?.numero ?? null}
      nouvelle={`/factures/nouvelle?client=${budget.client_id}`}
      retour={`/clients/${budget.client_id}/budgets/${budget.id}/bilan`}
    />
  )
}
