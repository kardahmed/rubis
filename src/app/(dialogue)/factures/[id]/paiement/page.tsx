import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { FormPaiement } from '@/components/FormPaiement'
import { aujourdhui } from '@/lib/calculs'
import { lireFacture } from '@/lib/donnees'
import { listerComptes } from '@/lib/donnees-tresorerie'

export const metadata: Metadata = { title: 'Enregistrer un paiement' }

export default async function PaiementFacture({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [facture, comptes] = await Promise.all([lireFacture(id), listerComptes()])
  if (!facture) notFound()
  if (facture.statut !== 'validee' || facture.reste <= 0) redirect(`/factures/${facture.id}`)

  return (
    <FormPaiement
      key={`${facture.id}-${facture.reste}`}
      facture={{ id: facture.id, numero: facture.numero ?? '', client_nom: facture.client_nom, reste: facture.reste, mode_paiement: facture.mode_paiement }}
      jour={aujourdhui()}
      comptes={comptes.filter((c) => c.genre === 'banque' && c.devise === 'DZD').map((c) => ({ id: c.id, nom: c.nom, principal: c.principal }))}
      tresorerie={comptes.length > 0}
    />
  )
}
