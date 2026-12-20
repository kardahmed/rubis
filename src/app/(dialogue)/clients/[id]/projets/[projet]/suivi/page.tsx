import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormAnnulerVideo, FormReattribuerVideo, FormReporterVideo } from '@/components/FormsMissions'
import { listerMissions, lireMission } from '@/lib/donnees-missions'
import { retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Suivi de la vidéo' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Le suivi d'une vidéo (maquette validée le 20/12/2026) : la reporter, la réattribuer à un autre projet, l'annuler.
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  const page = m.pages.find((p) => p.id === un(sp.page))
  const video = page?.videos.find((v) => v.id === un(sp.id))
  if (!page || !video) notFound()
  const retour = retourDepuis(id, m.id, page.id)
  const quoi = un(sp.quoi)
  if (quoi === 'reporter') return <FormReporterVideo m={m} page={page} video={video} retour={retour} />
  if (quoi === 'annuler') return <FormAnnulerVideo m={m} page={page} video={video} retour={retour} />
  if (quoi === 'reattribuer') {
    // Les autres projets du client qui ont une page Stratégie créatives.
    const projets = (await listerMissions(id))
      .filter((x) => x.id !== m.id)
      .map((x) => ({ id: x.id, nom: x.nom, pages: x.pages.filter((p) => p.genre === 'creatives').map((p) => ({ id: p.id, titre: p.titre })) }))
      .filter((x) => x.pages.length)
    return <FormReattribuerVideo m={m} page={page} video={video} projets={projets} retour={retour} />
  }
  notFound()
}
