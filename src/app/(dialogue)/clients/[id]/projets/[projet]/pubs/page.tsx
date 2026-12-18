import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { pubsDuBudget } from '@/components/AdsProjet'
import { FormLierPubs } from '@/components/FormsMissions'
import { lireMission } from '@/lib/donnees-missions'
import { retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Pubs de la vidéo' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Les pubs qui diffusent une vidéo, parmi celles des campagnes du budget du projet.
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  const page = m.pages.find((p) => p.id === un(sp.page))
  const video = page?.videos.find((v) => v.id === un(sp.id))
  if (!page || !video) notFound()
  const pubs = m.budget_id ? await pubsDuBudget(m.budget_id) : []
  return <FormLierPubs m={m} page={page} video={video} pubs={pubs.map((p) => ({ id: p.id, nom: p.nom, campagne: p.campagne }))} retour={retourDepuis(id, m.id, page.id)} />
}
