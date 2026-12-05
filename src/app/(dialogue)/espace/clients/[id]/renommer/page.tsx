import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormRenommerClientAgence } from '@/components/FormsAgenceEspace'
import { lireClientAgence } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Renommer le client' }

export default async function RenommerClientAgence({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const fiche = await lireClientAgence(id)
  if (!fiche) notFound()
  return <FormRenommerClientAgence client={fiche.client} />
}
