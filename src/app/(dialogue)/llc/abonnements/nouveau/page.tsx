import type { Metadata } from 'next'
import { FormAbonnementLlc } from '@/components/FormAbonnementLlc'
import { ajouterAns, aujourdhui } from '@/lib/calculs'
import { estIdentifiant } from '@/lib/donnees'
import { listerClientsLlc } from '@/lib/donnees-llc'

export const metadata: Metadata = { title: 'Ajouter un abonnement de la LLC' }

export default async function NouvelAbonnementLlc({ searchParams }: { searchParams: Promise<{ client?: string | string[]; depuis?: string | string[] }> }) {
  const [{ client, depuis }, clients] = await Promise.all([searchParams, listerClientsLlc()])
  return (
    <FormAbonnementLlc
      clients={clients}
      echeanceDefaut={ajouterAns(aujourdhui(), 1)}
      clientInitial={typeof client === 'string' && estIdentifiant(client) ? client : undefined}
      depuis={typeof depuis === 'string' && estIdentifiant(depuis) ? depuis : undefined}
    />
  )
}
