import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormDemande } from '@/components/FormsEspace'
import { OBJECTIFS, PLATEFORMES, ZONES } from '@/lib/ads'
import { lireMesAds, lireMonEspace, nomBudgetClient } from '@/lib/espace-client'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Demander une campagne' }

export default async function DemanderUneCampagne() {
  const [espace, ads] = await Promise.all([lireMonEspace(), lireMesAds()])
  if (!espace || espace.client.type !== 'pro') notFound()
  // Les plateformes que je lui demande, sinon toutes.
  const plateformes = espace.client.plateformes.length ? PLATEFORMES.filter((p) => espace.client.plateformes.includes(p)) : [...PLATEFORMES]
  const ouverts = ads.budgets.filter((b) => b.etat === 'ouvert').map((b) => ({ id: b.id, label: `${nomBudgetClient(b)}, ${da(b.budget)}` }))
  return <FormDemande plateformes={plateformes} objectifs={OBJECTIFS.map((o) => o.nom)} zones={ZONES} budgets={ouverts} />
}
