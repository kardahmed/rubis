import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormRetirerClientAgence } from '@/components/FormsAgenceEspace'
import { lireAdsClientAgence, lireClientAgence } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Retirer le client' }

// Un client qui a un bon de commande ou une campagne ne se retire pas.
export default async function RetirerClientAgence({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const fiche = await lireClientAgence(id)
  if (!fiche) notFound()
  const ads = await lireAdsClientAgence(id)
  if (ads.budgets.length) notFound()
  return <FormRetirerClientAgence client={fiche.client} />
}
