import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ChoixCampagnesLlc } from '@/components/CampagnesLlc'
import { lireClientLlc } from '@/lib/donnees-llc'
import { listerChoixCampagnesLlc } from '@/lib/donnees-llc-campagnes'

export const metadata: Metadata = { title: 'Attribuer des campagnes' }

// Les campagnes de Meta de 2026 à cocher pour un client de la LLC (30/12/2026).
export default async function CampagnesClientLlc({ params }: { params: Promise<{ id: string }> }) {
  const client = await lireClientLlc((await params).id)
  if (!client) notFound()
  const choix = await listerChoixCampagnesLlc(client.id)
  return <ChoixCampagnesLlc client={{ id: client.id, nom: client.nom }} choix={choix} />
}
