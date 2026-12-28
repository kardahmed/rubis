import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FenetreRapport } from '@/components/FenetreRapport'
import { aujourdhui } from '@/lib/calculs'
import { lireClientAgence, lireMonEspace } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Télécharger le rapport' }

// « Télécharger le rapport » d'un client de l'agence, depuis sa page (maquettes validées par Ahmad le 27/12/2026).
export default async function TelechargerRapportClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [espace, fiche] = await Promise.all([lireMonEspace(), lireClientAgence(id)])
  if (!espace || espace.client.type !== 'agence' || !fiche) notFound()
  const { client } = fiche
  return <FenetreRapport sous={client.nom} action={`/espace/clients/${client.id}/rapport/pdf`} retour={`/espace/clients/${client.id}`} societes={[]} choisie="" jour={aujourdhui()} />
}
