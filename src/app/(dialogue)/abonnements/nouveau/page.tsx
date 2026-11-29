import type { Metadata } from 'next'
import { FormAbonnement } from '@/components/FormAbonnement'
import { ajouterAns, aujourdhui } from '@/lib/calculs'
import { estIdentifiant, listerClients } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Ajouter un abonnement' }

export default async function NouvelAbonnement({ searchParams }: { searchParams: Promise<{ client?: string | string[] }> }) {
  const { client } = await searchParams
  const clients = await listerClients()
  return (
    <FormAbonnement
      clients={clients}
      echeanceDefaut={ajouterAns(aujourdhui(), 1)}
      clientInitial={typeof client === 'string' && estIdentifiant(client) ? client : undefined}
    />
  )
}
