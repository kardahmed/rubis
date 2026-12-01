import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormFrais } from '@/components/FormFrais'
import { lireFrais, listerClients } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Modifier l’abonnement' }

export default async function ModifierFrais({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [frais, clients] = await Promise.all([lireFrais(id), listerClients()])
  if (!frais) notFound()
  return <FormFrais key={frais.id} frais={frais} clients={clients} />
}
