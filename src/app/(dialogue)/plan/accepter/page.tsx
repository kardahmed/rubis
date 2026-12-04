import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormBudget } from '@/components/FormBudget'
import { nomBudget } from '@/lib/budgets'
import { dateFr } from '@/lib/calculs'
import { lireBudget, lireClient, lireProfil, listerCombinaisons } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Bon de commande à accepter' }

// Accepter (avec mes leviers) ou refuser (avec un motif) un bon de commande créé par un client (?budget=…).
export default async function AccepterBonDeCommande({ searchParams }: { searchParams: Promise<{ budget?: string | string[] }> }) {
  const { budget: id } = await searchParams
  const budget = typeof id === 'string' ? await lireBudget(id) : null
  if (!budget || budget.etat !== 'attente') notFound()
  const [client, profil, combinaisons] = await Promise.all([lireClient(budget.client_id), lireProfil(), listerCombinaisons()])
  if (!client) notFound()
  return (
    <FormBudget
      client={{ id: client.id, nom: client.nom, budget_ads: client.budget_ads }}
      factures={[]}
      combinaisons={combinaisons}
      defauts={{ taux: profil.taux_dollar, transaction: profil.frais_transaction }}
      aAccepter={{ id: budget.id, numero: nomBudget(budget), budget: budget.budget, date: dateFr(budget.date) }}
    />
  )
}
