import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormDupliquerMission } from '@/components/FormsMissions'
import { ajouterJours } from '@/lib/calculs'
import { lireMission } from '@/lib/donnees-missions'

export const metadata: Metadata = { title: 'Dupliquer le projet' }

// Dupliquer un projet pour la saison suivante (proposition 2).
export default async function Fenetre({ params }: { params: Promise<{ id: string; projet: string }> }) {
  const { id, projet } = await params
  const m = await lireMission(projet, id)
  if (!m) notFound()
  // Proposé : un an après son début.
  const debut = `${Number(m.debut.slice(0, 4)) + 1}${m.debut.slice(4)}`
  return <FormDupliquerMission m={m} debutPropose={/^\d{4}-02-29$/.test(debut) ? ajouterJours(debut.replace('-29', '-28'), 0) : debut} />
}
