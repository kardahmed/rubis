import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormVisuel } from '@/components/FormsMissions'
import { lireMission } from '@/lib/donnees-missions'
import { retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Visuel' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Ajouter ou modifier un visuel à faire (Design).
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  const page = m.pages.find((p) => p.id === un(sp.page))
  if (!page) notFound()
  const idVisuel = un(sp.id)
  const visuel = idVisuel ? (page.visuels.find((v) => v.id === idVisuel) ?? null) : null
  if (idVisuel && !visuel) notFound()
  return <FormVisuel m={m} page={page} visuel={visuel} retour={retourDepuis(id, m.id, page.id)} />
}
