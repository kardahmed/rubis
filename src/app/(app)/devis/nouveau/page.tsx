import type { Metadata } from 'next'
import { EditeurDevis } from '@/components/EditeurDevis'
import { aujourdhui } from '@/lib/calculs'
import { estIdentifiant, lireDerniersPrix, lireProfil, listerClients, listerServices } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Nouveau devis' }

export default async function NouveauDevis({ searchParams }: { searchParams: Promise<{ client?: string | string[] }> }) {
  const { client } = await searchParams
  const clientInitial = typeof client === 'string' && estIdentifiant(client) ? client : undefined
  const [clients, services, profil, derniersPrix] = await Promise.all([listerClients(), listerServices(), lireProfil(), lireDerniersPrix()])
  return (
    <EditeurDevis
      clients={clients}
      services={services}
      derniersPrix={derniersPrix}
      activites={profil.activites}
      defauts={{ acompte_pct: profil.acompte_pct, validite_jours: profil.validite_jours, mention_tva: profil.mention_tva }}
      jour={aujourdhui()}
      clientInitial={clientInitial}
    />
  )
}
