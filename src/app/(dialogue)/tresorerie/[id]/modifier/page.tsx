import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormModifierCompte } from '@/components/FormsTresorerie'
import { lireCompte } from '@/lib/donnees-tresorerie'

export const metadata: Metadata = { title: 'Modifier le compte' }

export default async function ModifierCompte({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const compte = await lireCompte(id)
  if (!compte) notFound()
  return <FormModifierCompte compte={compte} />
}
