import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormAbonnement } from '@/components/FormAbonnement'
import { lireAbonnement, lireProfil, listerClients, listerFrais } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Modifier l’abonnement' }

export default async function ModifierAbonnement({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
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
    />
  )
}
