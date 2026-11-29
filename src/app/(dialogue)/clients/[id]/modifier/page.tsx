import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormClient } from '@/components/FormClient'
import { lireClient } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Modifier le client' }

export default async function ModifierClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const client = await lireClient(id)
  if (!client) notFound()
  return (
    <>
      <h1>Modifier le client</h1>
      <FormClient client={client} />
    </>
  )
}
