import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormRetirerClient } from '@/components/FormsAgence'
import { lireClient, listerBudgets } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Retirer le client' }

// Retirer un client d'agence. Un client qui a un bon de commande ou une campagne ne se retire pas.
export default async function RetirerClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [client, budgets] = await Promise.all([lireClient(id), listerBudgets(id)])
  if (!client?.agence_id || budgets.length) notFound()
  return (
    <>
      <h1>Retirer {client.nom} ?</h1>
      <FormRetirerClient client={client} />
    </>
  )
}
