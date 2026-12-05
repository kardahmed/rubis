import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormRenommerProjet } from '@/components/FormsProjets'
import { lireProjet } from '@/lib/donnees-projets'

export const metadata: Metadata = { title: 'Renommer le projet' }

export default async function RenommerProjetLlc({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const projet = await lireProjet(id)
  if (!projet) notFound()
  return <FormRenommerProjet projet={projet} base="/llc/projets" />
}
