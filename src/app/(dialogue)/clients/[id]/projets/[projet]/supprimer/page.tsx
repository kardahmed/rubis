import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormSupprimerMission } from '@/components/FormsMissions'
import { lireMission } from '@/lib/donnees-missions'

export const metadata: Metadata = { title: 'Supprimer le projet' }

// Supprimer un projet, après avoir écrit son nom.
export default async function Fenetre({ params }: { params: Promise<{ id: string; projet: string }> }) {
  const { id, projet } = await params
  const m = await lireMission(projet, id)
  if (!m) notFound()
  return <FormSupprimerMission m={m} />
}
