import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormModifierCompteLlc } from '@/components/FormsTresorerieLlc'
import { lireCompteLlc } from '@/lib/donnees-llc'

export const metadata: Metadata = { title: 'Modifier le compte' }

export default async function ModifierCompteLlc({ params }: { params: Promise<{ id: string }> }) {
  const compte = await lireCompteLlc((await params).id)
  if (!compte) notFound()
  return <FormModifierCompteLlc compte={compte} />
}
