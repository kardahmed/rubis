import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { FormCheque } from '@/components/FormCheque'
import { aujourdhui } from '@/lib/calculs'
import { lirePaiement } from '@/lib/donnees'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Chèque rejeté par la banque' }

export default async function RejetCheque({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const p = await lirePaiement(id)
  if (!p || p.mode !== 'cheque') notFound()
  if (p.cheque_statut === 'rejete' || p.cheque_statut === 'recu') redirect(`/factures/${p.facture_id}`)
  return (
    <FormCheque
      genre="rejet"
      jour={aujourdhui()}
      cheque={{
        id: p.id,
        facture_id: p.facture_id,
        resume: `Chèque${p.cheque_numero ? ` n° ${p.cheque_numero}` : ''} de ${p.client_nom}, ${da(p.montant)}.`,
        montant: da(p.montant),
        facture: p.facture_numero,
      }}
    />
  )
}
