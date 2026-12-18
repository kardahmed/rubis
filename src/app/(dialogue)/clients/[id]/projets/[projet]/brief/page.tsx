import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormBrief } from '@/components/FormsMissions'
import { lireMission } from '@/lib/donnees-missions'
import { retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Brief du projet' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Le brief guidé du projet.
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  return <FormBrief m={m} retour={retourDepuis(id, m.id, un(sp.depuis))} />
}
