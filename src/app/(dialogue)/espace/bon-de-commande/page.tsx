import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormBonDeCommande } from '@/components/FormsEspace'
import { lireMonEspace } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Nouveau bon de commande' }

export default async function NouveauBonDeCommande() {
  const espace = await lireMonEspace()
  if (!espace || espace.client.budget_ads !== 'bc' || espace.client.type === 'particulier') notFound()
  return <FormBonDeCommande />
}
