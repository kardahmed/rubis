import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormNouveauClient } from '@/components/FormsAgenceEspace'
import { lireMonEspace } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Nouveau client' }

// L'agence ajoute un de ses clients.
export default async function NouveauClientAgence() {
  const espace = await lireMonEspace()
  if (!espace || espace.client.type !== 'agence') notFound()
  return <FormNouveauClient />
}
