import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormClient } from '@/components/FormClient'
import { lireClient, listerGroupes } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Modifier le client' }

export default async function ModifierClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [client, groupes] = await Promise.all([lireClient(id), listerGroupes()])
  // Un client d’agence ne se modifie pas ici et ne reçoit pas d’invitation : il ne voit pas Rubis.
  if (!client || client.agence_id) notFound()
  return (
    <>
      <h1>Modifier le client</h1>
      <FormClient client={client} groupes={groupes} />
    </>
  )
}
