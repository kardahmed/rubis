import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormModifierPage } from '@/components/FormsMissions'
import { lireMission } from '@/lib/donnees-missions'
import { retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Brief de la page' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Le brief d'une page, son titre et son échéance.
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  const page = m.pages.find((p) => p.id === un(sp.page))
  if (!page) notFound()
  return <FormModifierPage m={m} page={page} retour={retourDepuis(id, m.id, un(sp.depuis) || page.id)} />
}
