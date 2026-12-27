import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { confierClientEspace } from '@/app/(espace)/espace/equipe-actions'
import { FormConfierClient } from '@/components/FormsEquipe'
import { lireEquipe, lireMesClients, lireMonEspace } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Changer le project manager' }

// Le propriétaire de l'agence confie un client à un project manager, ou le reprend (maquette validée le 27/12/2026).
export default async function ProjectManagerDuClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [espace, equipe, clients] = await Promise.all([lireMonEspace(), lireEquipe(), lireMesClients()])
  if (!espace || espace.client.type !== 'agence' || espace.membre || !equipe) notFound()
  const client = clients.find((c) => c.id === id)
  if (!client) notFound()
  const choix = [{ value: '', label: equipe.proprietaire.nom }, ...equipe.membres.map((m) => ({ value: m.id, label: m.nom }))].sort((a, b) => a.label.localeCompare(b.label, 'fr'))
  return <FormConfierClient action={confierClientEspace} client={{ id: client.id, nom: client.nom }} choix={choix} actuel={client.pm_id ?? ''} retour="/espace/clients" />
}
