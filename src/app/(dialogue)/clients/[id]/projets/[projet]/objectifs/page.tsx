import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { genresDuBudget } from '@/components/AdsProjet'
import { FormObjectifs } from '@/components/FormsMissions'
import { lireMission } from '@/lib/donnees-missions'
import { retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Objectifs chiffrés' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Les objectifs chiffrés du projet, comparés aux résultats des campagnes de son budget.
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  const genres = await genresDuBudget(m.budget_id)
  return <FormObjectifs m={m} genres={genres} retour={retourDepuis(id, m.id, un(sp.depuis))} />
}
