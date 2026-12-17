import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormAbonnement } from '@/components/FormAbonnement'
import { estIdentifiant, lireAbonnement, lireProfil, listerClients, listerFrais } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Modifier l’abonnement' }

export default async function ModifierAbonnement({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ depuis?: string | string[] }> }) {
  const [{ id }, { depuis }] = await Promise.all([params, searchParams])
  const [abonnement, clients, frais, profil] = await Promise.all([lireAbonnement(id), listerClients(), listerFrais(), lireProfil()])
  if (!abonnement) notFound()
  return (
    <FormAbonnement
      key={abonnement.id}
      abonnement={abonnement}
      clients={clients}
      frais={frais}
      reglages={{ transaction: profil.frais_transaction, marge: profil.marge_refacturation }}
      echeanceDefaut={abonnement.echeance}
      depuis={typeof depuis === 'string' && estIdentifiant(depuis) ? depuis : undefined}
    />
  )
}
