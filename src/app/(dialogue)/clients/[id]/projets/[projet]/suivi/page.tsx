import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import {
  FormAnnulerPage,
  FormAnnulerVideo,
  FormAnnulerVisuel,
  FormReattribuerPage,
  FormReattribuerVideo,
  FormReattribuerVisuel,
  FormReporterPage,
  FormReporterVideo,
  FormReporterVisuel,
} from '@/components/FormsMissions'
import { listerMissions, lireMission } from '@/lib/donnees-missions'
import { retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Suivi' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Le suivi d'une vidéo, ou d'une page entière sans « id » (maquette validée le 20/12/2026) : la reporter, la réattribuer
// à un autre projet du client, l'annuler.
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  const page = m.pages.find((p) => p.id === un(sp.page))
  // Une trace de page partie ailleurs ne se suit plus ; les vidéos d'une page annulée, si.
  if (!page || page.suivi === 'reattribuee') notFound()
  const retour = retourDepuis(id, m.id, page.id)
  const quoi = un(sp.quoi)
  // Un visuel de la page Design.
  if (un(sp.visuel)) {
    const visuel = page.visuels.find((v) => v.id === un(sp.visuel))
    if (!visuel) notFound()
    if (quoi === 'reporter') return <FormReporterVisuel m={m} page={page} visuel={visuel} retour={retour} />
    if (quoi === 'annuler') return <FormAnnulerVisuel m={m} page={page} visuel={visuel} retour={retour} />
    if (quoi === 'reattribuer') {
      const projets = (await listerMissions(id))
        .filter((x) => x.id !== m.id)
        .map((x) => ({ id: x.id, nom: x.nom, pages: x.pages.filter((p) => p.genre === 'design' && !p.suivi).map((p) => ({ id: p.id, titre: p.titre })) }))
        .filter((x) => x.pages.length)
      return <FormReattribuerVisuel m={m} page={page} visuel={visuel} projets={projets} retour={retour} />
    }
    notFound()
  }
  if (!un(sp.id)) {
    if (page.suivi) notFound()
    if (quoi === 'reporter') return <FormReporterPage m={m} page={page} retour={retour} />
    if (quoi === 'annuler') return <FormAnnulerPage m={m} page={page} retour={retour} />
    if (quoi === 'reattribuer') {
      const projets = (await listerMissions(id)).filter((x) => x.id !== m.id).map((x) => ({ id: x.id, nom: x.nom }))
      return <FormReattribuerPage m={m} page={page} projets={projets} retour={retour} />
    }
    notFound()
  }
  const video = page.videos.find((v) => v.id === un(sp.id))
  if (!video) notFound()
  if (quoi === 'reporter') return <FormReporterVideo m={m} page={page} video={video} retour={retour} />
  if (quoi === 'annuler') return <FormAnnulerVideo m={m} page={page} video={video} retour={retour} />
  if (quoi === 'reattribuer') {
    // Les autres projets du client qui ont une page Stratégie créatives.
    const projets = (await listerMissions(id))
      .filter((x) => x.id !== m.id)
      .map((x) => ({ id: x.id, nom: x.nom, pages: x.pages.filter((p) => p.genre === 'creatives' && !p.suivi).map((p) => ({ id: p.id, titre: p.titre })) }))
      .filter((x) => x.pages.length)
    return <FormReattribuerVideo m={m} page={page} video={video} projets={projets} retour={retour} />
  }
  notFound()
}
