import type { Metadata } from 'next'
import { FormAbonnement } from '@/components/FormAbonnement'
import { ajouterAns, aujourdhui } from '@/lib/calculs'
import { estIdentifiant, lireProfil, listerClients, listerFrais } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Ajouter un abonnement' }

export default async function NouvelAbonnement({ searchParams }: { searchParams: Promise<{ client?: string | string[]; depuis?: string | string[] }> }) {
  const { client, depuis } = await searchParams
  const [clients, frais, profil] = await Promise.all([listerClients(), listerFrais(), lireProfil()])
  return (
    <FormAbonnement
      clients={clients}
      frais={frais}
      reglages={{ transaction: profil.frais_transaction, marge: profil.marge_refacturation }}
      echeanceDefaut={ajouterAns(aujourdhui(), 1)}
      clientInitial={typeof client === 'string' && estIdentifiant(client) ? client : undefined}
      depuis={typeof depuis === 'string' && estIdentifiant(depuis) ? depuis : undefined}
    />
  )
}
