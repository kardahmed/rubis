import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormAjouterPage } from '@/components/FormsMissions'
import { lireMission } from '@/lib/donnees-missions'
import { retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Ajouter une page' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Ajouter une page au projet : une page type qui manque, ou une page libre.
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  return <FormAjouterPage m={m} retour={retourDepuis(id, m.id, un(sp.depuis))} />
}
