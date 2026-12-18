import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormFait } from '@/components/FormFait'
import { lireMonEspace } from '@/lib/espace-client'
import { lireMonProjet } from '@/lib/espace-projets'

export const metadata: Metadata = { title: 'C’est fait' }

// Le client marque sa tâche faite (proposition 4, point ouvert du cahier) : un message et des fichiers s'il veut.
export default async function TacheFaite({ searchParams }: { searchParams?: Promise<{ tache?: string | string[]; projet?: string | string[] }> }) {
  const sp = (await searchParams) ?? {}
  const projet = typeof sp.projet === 'string' ? sp.projet : ''
  const tache = typeof sp.tache === 'string' ? sp.tache : ''
  const [espace, p] = await Promise.all([lireMonEspace(), lireMonProjet(projet)])
  const t = p?.taches.find((x) => x.id === tache && x.responsable === 'client')
  if (!espace || !p || !t) notFound()
  return <FormFait clientId={espace.client.id} projet={{ id: p.id, nom: p.nom }} tache={{ id: t.id, titre: t.titre, date: t.date, fait: t.etat === 'fait' }} />
}
