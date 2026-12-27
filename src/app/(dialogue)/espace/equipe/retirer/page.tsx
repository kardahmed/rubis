import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { retirerMembreEspace } from '@/app/(espace)/espace/equipe-actions'
import { FormRetirerMembre } from '@/components/FormsEquipe'
import { lireEquipe, lireMonEspace } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Retirer un project manager' }

// Le propriétaire de l'agence retire un project manager : ses clients lui reviennent.
export default async function RetirerMembre({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const [espace, equipe] = await Promise.all([lireMonEspace(), lireEquipe()])
  if (!espace || espace.client.type !== 'agence' || espace.membre || !equipe) notFound()
  const membre = equipe.membres.find((m) => m.id === sp.membre)
  if (!membre) notFound()
  return <FormRetirerMembre action={retirerMembreEspace} membre={{ id: membre.id, nom: membre.nom, clients: membre.clients }} proprietaire={equipe.proprietaire.nom} retour="/espace/equipe" />
}
