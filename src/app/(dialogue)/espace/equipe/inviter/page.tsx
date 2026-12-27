import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { inviterMembreEspace, renvoyerInvitationEspace } from '@/app/(espace)/espace/equipe-actions'
import { FormInviterMembre } from '@/components/FormsEquipe'
import { lireEquipe, lireMesClients, lireMonEspace } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Inviter un project manager' }

// Le propriétaire de l'agence invite un project manager et coche les clients à lui confier ; « membre » : il lui renvoie son lien.
export default async function InviterMembre({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const [espace, equipe, clients] = await Promise.all([lireMonEspace(), lireEquipe(), lireMesClients()])
  if (!espace || espace.client.type !== 'agence' || espace.membre || !equipe) notFound()
  const id = typeof sp.membre === 'string' ? sp.membre : ''
  const membre = id ? equipe.membres.find((m) => m.id === id) : undefined
  if (id && !membre) notFound()
  return (
    <FormInviterMembre
      action={membre ? renvoyerInvitationEspace : inviterMembreEspace}
      agence={espace.client.nom}
      clients={clients.map((c) => ({ id: c.id, nom: c.nom }))}
      membre={membre ? { id: membre.id, nom: membre.nom, email: membre.email } : undefined}
      retour="/espace/equipe"
    />
  )
}
