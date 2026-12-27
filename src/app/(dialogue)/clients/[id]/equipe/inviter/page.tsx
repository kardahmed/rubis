import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { inviterMembreRubis, renvoyerInvitationRubis } from '@/app/(app)/clients/equipe-actions'
import { FormInviterMembre } from '@/components/FormsEquipe'
import { lireClient, lireEspace, listerEquipeAgence, listerNomsClientsAgence } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Inviter un project manager' }

// Sur la fiche d'une agence (onglet « Espace client ») : j'invite un project manager de son équipe et je coche les clients à
// lui confier ; « membre » : je lui renvoie son lien (maquette validée le 27/12/2026).
export default async function InviterMembreAgence({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  const [client, espace, equipe, clients] = await Promise.all([lireClient(id), lireEspace(id), listerEquipeAgence(id), listerNomsClientsAgence(id)])
  if (!client || client.type !== 'agence' || !espace || !equipe) notFound()
  const membreId = typeof sp.membre === 'string' ? sp.membre : ''
  const membre = membreId ? equipe.find((m) => m.id === membreId) : undefined
  if (membreId && !membre) notFound()
  return (
    <FormInviterMembre
      action={membre ? renvoyerInvitationRubis : inviterMembreRubis}
      agence={client.nom}
      clients={clients}
      membre={membre ? { id: membre.id, nom: membre.nom, email: membre.email } : undefined}
      champs={{ agence: client.id }}
      retour={`/clients/${client.id}?onglet=espace`}
      tu
    />
  )
}
