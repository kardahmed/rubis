import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormVideo } from '@/components/FormsMissions'
import { origineSite } from '@/lib/donnees-drive'
import { lireMission } from '@/lib/donnees-missions'
import { estRetourGroupe, retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Vidéo' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Ajouter ou modifier le script d’une vidéo (Stratégie créatives).
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  const page = m.pages.find((p) => p.id === un(sp.page))
  if (!page) notFound()
  const idVideo = un(sp.id)
  const video = idVideo ? (page.videos.find((v) => v.id === idVideo) ?? null) : null
  if (idVideo && !video) notFound()
  return <FormVideo m={m} page={page} video={video} origine={await origineSite()} retour={retourDepuis(id, m.id, estRetourGroupe(un(sp.depuis)) || /^pubn?\./.test(un(sp.depuis)) ? un(sp.depuis) : page.id)} />
}
