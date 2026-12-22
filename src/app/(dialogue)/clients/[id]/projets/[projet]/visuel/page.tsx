import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { pubsDesElements } from '@/components/AdsProjet'
import { FormVisuel } from '@/components/FormsMissions'
import { SectionPubsLiees } from '@/components/Projets'
import { lireJournal, lireMission } from '@/lib/donnees-missions'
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
  // Un visuel existant : son suivi (maquette validée le 20/12/2026), sous le formulaire.
  const fenetre = (quoi: string) => `/clients/${id}/projets/${m.id}/suivi?quoi=${quoi}&page=${page.id}&visuel=${visuel?.id}`
  const suivi = visuel
    ? { journal: (await lireJournal(page.id)).filter((e) => e.element === visuel.id), reporter: fenetre('reporter'), reattribuer: fenetre('reattribuer'), annuler: fenetre('annuler') }
    : undefined
  // Ses pubs liées (maquette validée le 22/12/2026), quand le projet a un budget.
  const pubs = visuel && m.budget_id ? ((await pubsDesElements(m.budget_id, [visuel])).get(visuel.id) ?? []) : null
  const lier = visuel ? `/clients/${id}/projets/${m.id}/pubs?quoi=visuel&page=${page.id}&id=${visuel.id}` : ''
  return (
    <FormVisuel m={m} page={page} visuel={visuel} retour={retourDepuis(id, m.id, page.id)} suivi={suivi} pubs={pubs ? <SectionPubsLiees pubs={pubs} lier={lier} /> : undefined} />
  )
}
