import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { confierClientRubis } from '@/app/(app)/clients/equipe-actions'
import { FormConfierClient } from '@/components/FormsEquipe'
import { lireClient, lireProjectManagers, listerEquipeAgence } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Changer le project manager' }

// Le client d'une agence (« Ses clients », sur la fiche de l'agence) : je change son project manager (maquette validée le 27/12/2026).
export default async function ProjectManagerClientAgence({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const client = await lireClient(id)
  if (!client?.agence_id) notFound()
  const [agence, equipe, pms] = await Promise.all([lireClient(client.agence_id), listerEquipeAgence(client.agence_id), lireProjectManagers(client.agence_id)])
  if (!agence || !equipe) notFound()
  const proprietaire = (agence.contact ?? '').trim() || agence.nom
  const choix = [{ value: '', label: proprietaire }, ...equipe.map((m) => ({ value: m.id, label: m.nom }))].sort((a, b) => a.label.localeCompare(b.label, 'fr'))
  return <FormConfierClient action={confierClientRubis} client={{ id: client.id, nom: client.nom }} choix={choix} actuel={pms.get(client.id) ?? ''} retour={`/clients/${agence.id}`} />
}
