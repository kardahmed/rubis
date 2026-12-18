import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormBloc } from '@/components/FormsMissions'
import type { GenreBloc } from '@/lib/missions'
import { lireMission } from '@/lib/donnees-missions'
import { retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Détails de la page' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Ajouter ou modifier un bloc des détails d'une page : texte, image, fichier ou lien.
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  const page = m.pages.find((p) => p.id === un(sp.page))
  if (!page) notFound()
  const idBloc = un(sp.id)
  const bloc = idBloc ? (page.blocs.find((b) => b.id === idBloc) ?? null) : null
  if (idBloc && !bloc) notFound()
  const genre = (['texte', 'image', 'fichier', 'lien'] as GenreBloc[]).find((g) => g === un(sp.genre)) ?? 'texte'
  return <FormBloc m={m} page={page} bloc={bloc} genre={genre} retour={retourDepuis(id, m.id, page.id)} />
}
