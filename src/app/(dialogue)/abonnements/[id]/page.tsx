import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormAbonnement } from '@/components/FormAbonnement'
import { lireAbonnement, listerClients } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Modifier l’abonnement' }

export default async function ModifierAbonnement({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [abonnement, clients] = await Promise.all([lireAbonnement(id), listerClients()])
  if (!abonnement) notFound()
  return <FormAbonnement key={abonnement.id} abonnement={abonnement} clients={clients} echeanceDefaut={abonnement.echeance} />
}
