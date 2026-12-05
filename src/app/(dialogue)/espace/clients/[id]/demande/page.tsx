import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormDemande } from '@/components/FormsEspace'
import { PLATEFORMES } from '@/lib/ads'
import { lireAdsClientAgence, lireClientAgence, nomBudgetClient } from '@/lib/espace-client'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Demander une campagne' }

// L'agence demande une campagne pour un de ses clients, comme une entreprise pour elle-même.
export default async function DemandeClientAgence({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const fiche = await lireClientAgence(id)
  if (!fiche) notFound()
  const ads = await lireAdsClientAgence(id)
  const plateformes = fiche.client.plateformes.length ? PLATEFORMES.filter((p) => fiche.client.plateformes.includes(p)) : [...PLATEFORMES]
  const ouverts = ads.budgets.filter((b) => b.etat === 'ouvert').map((b) => ({ id: b.id, label: `${nomBudgetClient(b)}, ${da(b.budget)}` }))
  return <FormDemande plateformes={plateformes} budgets={ouverts} client={fiche.client} />
}
