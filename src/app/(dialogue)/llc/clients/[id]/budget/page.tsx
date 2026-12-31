import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormBudgetLlc } from '@/components/FormBudgetLlc'
import { aujourdhui } from '@/lib/calculs'
import { lireClientLlc, lireLlc, listerBudgetsLlc, listerFacturesLlc } from '@/lib/donnees-llc'
import { etatFactureLlc, numeroBcSuivant, totalAPayer } from '@/lib/llc'

export const metadata: Metadata = { title: 'Budget Ads de la LLC' }

// Un bon de commande, ou un budget payé d'avance rattaché à une facture payée du client qui n'en a pas encore ouvert.
export default async function NouveauBudgetLlc({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ genre?: string | string[] }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  const client = await lireClientLlc(id)
  if (!client) notFound()
  const [llc, factures, budgets] = await Promise.all([lireLlc(), listerFacturesLlc(), listerBudgetsLlc(client.id)])
  const jour = aujourdhui()
  const prises = new Set(budgets.map((b) => b.facture_id).filter(Boolean))
  const payees = factures
    .filter((f) => f.client_id === client.id && f.statut === 'validee' && !prises.has(f.id) && etatFactureLlc(f, jour).etat === 'payee')
    .map((f) => ({ id: f.id, numero: f.numero ?? '', total: totalAPayer(f) }))
  return <FormBudgetLlc client={client} genre={sp.genre === 'avance' ? 'avance' : 'bc'} factures={payees} prochain={numeroBcSuivant(llc)} jour={jour} />
}
