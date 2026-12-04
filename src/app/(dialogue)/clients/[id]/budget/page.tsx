import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormBudget } from '@/components/FormBudget'
import { lireClient, lireProfil, listerCombinaisons, listerFacturesAvance } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Budget Ads' }

// Nouveau budget Ads d'un client : un bon de commande, ou un budget payé d'avance, selon son mode « Budget Ads ».
export default async function NouveauBudget({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [client, profil, combinaisons, factures] = await Promise.all([lireClient(id), lireProfil(), listerCombinaisons(), listerFacturesAvance(id)])
  // Un client qui paie la pub sur son propre compte n'a pas de budget vendu.
  if (!client || client.budget_ads === 'compte_client') notFound()
  return (
    <FormBudget
      client={{ id: client.id, nom: client.nom, budget_ads: client.budget_ads }}
      factures={client.budget_ads === 'avance' ? factures : []}
      combinaisons={combinaisons}
      defauts={{ taux: profil.taux_dollar, transaction: profil.frais_transaction }}
    />
  )
}
