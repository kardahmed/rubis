import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormBonDeCommande } from '@/components/FormsEspace'
import { lireClientAgence } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Nouveau bon de commande' }

// L'agence crée le bon de commande d'un de ses clients, en mode « Bon de commande ».
export default async function BonDeCommandeClientAgence({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const fiche = await lireClientAgence(id)
  if (!fiche || fiche.client.budget_ads !== 'bc') notFound()
  return <FormBonDeCommande client={fiche.client} />
}
