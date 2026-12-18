import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormTache } from '@/components/FormsMissions'
import { lireMission } from '@/lib/donnees-missions'
import { retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Tâche' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Ajouter ou modifier une tâche du projet.
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  const idTache = un(sp.id)
  const tache = idTache ? (m.taches.find((t) => t.id === idTache) ?? null) : null
  if (idTache && !tache) notFound()
  const page = un(sp.page)
  const pageDefaut = m.pages.some((p) => p.id === page) ? page : ''
  const depuis = un(sp.depuis) || (tache?.page_id ?? pageDefaut)
  return <FormTache m={m} tache={tache} pageDefaut={pageDefaut} retour={retourDepuis(id, m.id, depuis)} />
}
