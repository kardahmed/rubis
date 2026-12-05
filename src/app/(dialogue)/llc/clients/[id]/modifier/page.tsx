import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormClientLlc } from '@/components/FormsLlc'
import { lireClientLlc } from '@/lib/donnees-llc'

export const metadata: Metadata = { title: 'Modifier le client' }

export default async function ModifierClientLlc({ params }: { params: Promise<{ id: string }> }) {
  const client = await lireClientLlc((await params).id)
  if (!client) notFound()
  return <FormClientLlc client={client} />
}
