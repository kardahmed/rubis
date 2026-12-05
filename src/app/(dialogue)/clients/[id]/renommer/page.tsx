import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormRenommerClient } from '@/components/FormsAgence'
import { lireClient } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Renommer le client' }

// Renommer un client d'agence.
export default async function RenommerClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const client = await lireClient(id)
  if (!client?.agence_id) notFound()
  return (
    <>
      <div>
        <h1>Renommer le client</h1>
        <p className="sous">L’agence voit le nouveau nom dans son espace.</p>
      </div>
      <FormRenommerClient client={client} />
    </>
  )
}
