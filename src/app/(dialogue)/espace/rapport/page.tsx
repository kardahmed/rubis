import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FenetreRapport } from '@/components/FenetreRapport'
import { aujourdhui } from '@/lib/calculs'
import { identiteEspace, lireMonEspace, societesDeLEspace } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Télécharger le rapport' }

// « Télécharger le rapport », depuis la page Ads d'un particulier ou d'une entreprise (maquettes validées par Ahmad le
// 27/12/2026). Un groupe choisit sa société (celle de la page, sinon la première) ou toutes.
export default async function TelechargerRapport({ searchParams }: { searchParams?: Promise<{ societe?: string | string[] }> }) {
  const sp = (await searchParams) ?? {}
  const espace = await lireMonEspace()
  if (!espace || espace.client.type === 'agence') notFound()
  const societes = societesDeLEspace(espace)
  const voulue = typeof sp.societe === 'string' && societes.some((s) => s.id === sp.societe) ? sp.societe : ''
  return (
    <FenetreRapport
      sous={identiteEspace(espace).nom}
      action="/espace/rapport/pdf"
      retour={voulue ? `/espace/ads?societe=${voulue}` : '/espace/ads'}
      societes={societes.map((s) => ({ id: s.id, nom: s.nom }))}
      choisie={voulue || (societes[0]?.id ?? '')}
      jour={aujourdhui()}
    />
  )
}
