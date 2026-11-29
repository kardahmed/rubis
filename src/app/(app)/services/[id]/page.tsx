import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormService } from '@/components/FormService'
import { lireService } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Fiche service' }

export default async function FicheService({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const service = await lireService(id)
  if (!service) notFound()
  return <FormService service={service} />
}
