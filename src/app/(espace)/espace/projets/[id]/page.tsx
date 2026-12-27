import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { CorpsProjet } from '@/components/EspaceProjets'
import { lireMesAds, lireMonEspace, type MesAds } from '@/lib/espace-client'
import { lireMonProjet } from '@/lib/espace-projets'
import { cheminEspace, clientVu } from '@/lib/vue-client'

export const metadata: Metadata = { title: 'Projet' }

const AUCUNE: MesAds = { budgets: [], demandes: [], campagnes: [], indicateurs_caches: [] }

// Un de ses projets : son brief, ses pages publiées, sa partie Ads en dinars, ses étapes clés.
export default async function ProjetClient({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  const [espace, p] = await Promise.all([lireMonEspace(), lireMonProjet(id)])
  if (!espace || !p) notFound()
  const ads = p.budget_id ? await lireMesAds() : AUCUNE
  const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
  return <CorpsProjet p={p} ads={ads} base={cheminEspace('/espace')} onglet={un(sp.page)} vue={Boolean(clientVu())} affichage={un(sp.vue)} mois={un(sp.mois)} />
}
