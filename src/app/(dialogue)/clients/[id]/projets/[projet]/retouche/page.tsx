import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormRetouche } from '@/components/FormsMissions'
import { lireMission } from '@/lib/donnees-missions'
import { retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Demander une retouche' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Le dépôt du designer ne me va pas (maquette validée le 22/12/2026) : ce qu'il faut reprendre.
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  const page = m.pages.find((p) => p.id === un(sp.page))
  const visuel = page?.visuels.find((v) => v.id === un(sp.id))
  if (!page || !visuel) notFound()
  return <FormRetouche m={m} page={page} visuel={visuel} retour={retourDepuis(id, m.id, page.id)} />
}
