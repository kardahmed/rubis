import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { retirerMembreRubis } from '@/app/(app)/clients/equipe-actions'
import { FormRetirerMembre } from '@/components/FormsEquipe'
import { lireClient, lireProjectManagers, listerEquipeAgence } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Retirer un project manager' }

// Sur la fiche d'une agence : je retire un project manager de son équipe ; ses clients reviennent au propriétaire de l'agence.
export default async function RetirerMembreAgence({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  const [client, equipe, pms] = await Promise.all([lireClient(id), listerEquipeAgence(id), lireProjectManagers(id)])
  if (!client || client.type !== 'agence' || !equipe) notFound()
  const membre = equipe.find((m) => m.id === sp.membre)
  if (!membre) notFound()
  const clients = [...pms.values()].filter((pm) => pm === membre.id).length
  return (
    <FormRetirerMembre
      action={retirerMembreRubis}
      membre={{ id: membre.id, nom: membre.nom, clients }}
      proprietaire={(client.contact ?? '').trim() || client.nom}
      champs={{ agence: client.id }}
      retour={`/clients/${client.id}?onglet=espace`}
      tu
    />
  )
}
