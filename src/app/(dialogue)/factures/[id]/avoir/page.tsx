import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { FormAvoir } from '@/components/FormAvoir'
import { aujourdhui } from '@/lib/calculs'
import { lireFacture, lireProfil } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Faire un avoir' }

export default async function AvoirFacture({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [facture, profil] = await Promise.all([lireFacture(id), lireProfil()])
  if (!facture) notFound()
  // Un avoir se fait sur une facture validée, tant qu'il reste quelque chose à payer.
  if (facture.statut !== 'validee' || facture.reste <= 0) redirect(`/factures/${facture.id}`)

  return (
    <FormAvoir
      key={`${facture.id}-${facture.reste}`}
      facture={{ id: facture.id, numero: facture.numero ?? '', client_nom: facture.client_nom, total: facture.total, reste: facture.reste }}
      entiere={facture.paye === 0 && facture.avoir === 0}
      prochainNumero={`${profil.prefixe_avoir}${String(profil.prochain_avoir).padStart(3, '0')}`}
      jour={aujourdhui()}
    />
  )
}
