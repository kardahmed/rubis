import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormGroupe } from '@/components/FormGroupe'
import { lireGroupe } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Renommer le groupe' }

export default async function RenommerGroupe({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const groupe = await lireGroupe(id)
  if (!groupe) notFound()
  return (
    <>
      <h1>Renommer le groupe</h1>
      <FormGroupe groupe={groupe} />
    </>
  )
}
