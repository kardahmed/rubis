import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { pubsDuBudget } from '@/components/AdsProjet'
import { FormLierPubs, type ElementPubs } from '@/components/FormsMissions'
import { lireMission } from '@/lib/donnees-missions'
import { retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Pubs liées' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Les pubs qui diffusent une vidéo ou un visuel (maquette validée le 22/12/2026), parmi celles des campagnes du budget du
// projet. Pour un visuel, on revient dans sa fenêtre.
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  const page = m.pages.find((p) => p.id === un(sp.page))
  if (!page) notFound()
  let element: ElementPubs | null = null
  let retour = retourDepuis(id, m.id, page.id)
  if (un(sp.quoi) === 'visuel') {
    const v = page.visuels.find((x) => x.id === un(sp.id))
    if (v) {
      element = { quoi: 'visuel', id: v.id, nom: v.texte, pubs: v.pubs }
      retour = `/clients/${id}/projets/${m.id}/visuel?page=${page.id}&id=${v.id}`
    }
  } else {
    const v = page.videos.find((x) => x.id === un(sp.id))
    if (v) element = { quoi: 'video', id: v.id, nom: v.titre, pubs: v.pubs }
  }
  if (!element) notFound()
  const pubs = m.budget_id ? await pubsDuBudget(m.budget_id) : []
  // Proposition 12 (validée le 22/12/2026) : un visuel ne propose que les pubs images, une vidéo que les pubs vidéo. Une pub dont
  // on ne connaît pas le genre reste proposée, une pub déjà liée aussi (sinon « Enregistrer » la délierait).
  const genre = element.quoi === 'visuel' ? 'image' : 'video'
  const proposees = pubs.filter((p) => !p.genre || p.genre === genre || element.pubs.includes(p.id))
  return (
    <FormLierPubs
      m={m}
      page={page}
      element={element}
      pubs={proposees.map((p) => ({ id: p.id, nom: p.nom, campagne: p.campagne, genre: p.genre ?? '', vignette: p.vignette ?? '' }))}
      aucune={pubs.length === 0}
      retour={retour}
    />
  )
}
