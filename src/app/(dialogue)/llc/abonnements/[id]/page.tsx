import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormAbonnementLlc } from '@/components/FormAbonnementLlc'
import { estIdentifiant } from '@/lib/donnees'
import { lireAbonnementLlc, listerClientsLlc } from '@/lib/donnees-llc'

export const metadata: Metadata = { title: 'Modifier l’abonnement de la LLC' }

export default async function ModifierAbonnementLlc({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ depuis?: string | string[] }> }) {
  const [{ id }, { depuis }] = await Promise.all([params, searchParams])
  const [abonnement, clients] = await Promise.all([lireAbonnementLlc(id), listerClientsLlc()])
  if (!abonnement) notFound()
  return (
    <FormAbonnementLlc
      key={abonnement.id}
      abonnement={abonnement}
      clients={clients}
      echeanceDefaut={abonnement.echeance}
      depuis={typeof depuis === 'string' && estIdentifiant(depuis) ? depuis : undefined}
    />
  )
}
