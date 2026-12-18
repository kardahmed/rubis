import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { CorpsProjets } from '@/components/EspaceProjets'
import { lireMonEspace } from '@/lib/espace-client'
import { lireMesProjets } from '@/lib/espace-projets'
import { cheminEspace, clientVu } from '@/lib/vue-client'

export const metadata: Metadata = { title: 'Projets' }

// Ses projets (maquette validée le 18/12/2026) : ce que nous attendons de lui, ses projets, les prochaines étapes, ses livrables.
export default async function ProjetsClient() {
  const [espace, projets] = await Promise.all([lireMonEspace(), lireMesProjets()])
  if (!espace) notFound()
  if (espace.client.type === 'agence') redirect(cheminEspace('/espace/clients'))
  return <CorpsProjets projets={projets} base={cheminEspace('/espace')} vue={Boolean(clientVu())} />
}
