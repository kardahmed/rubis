import type { Metadata } from 'next'
import { FormFrais } from '@/components/FormFrais'
import { listerClients } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Ajouter un abonnement' }

export default async function NouveauFrais() {
  const clients = await listerClients()
  return <FormFrais clients={clients} />
}
