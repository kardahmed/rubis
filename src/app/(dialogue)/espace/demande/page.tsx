import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormDemande } from '@/components/FormsEspace'
import { lireMonEspace } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Demander une campagne' }

export default async function DemanderUneCampagne() {
  const espace = await lireMonEspace()
  if (!espace || espace.client.type !== 'pro') notFound()
  return <FormDemande />
}
