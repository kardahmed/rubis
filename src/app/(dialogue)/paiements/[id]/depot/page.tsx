import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { FormCheque } from '@/components/FormCheque'
import { aujourdhui } from '@/lib/calculs'
import { lirePaiement } from '@/lib/donnees'
import { listerComptes } from '@/lib/donnees-tresorerie'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Chèque déposé à la banque' }

export default async function DepotCheque({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [p, comptes] = await Promise.all([lirePaiement(id), listerComptes()])
  if (!p || p.mode !== 'cheque') notFound()
  if (p.cheque_statut !== 'recu') redirect(`/factures/${p.facture_id}`)
  return (
    <FormCheque
      genre="depot"
      jour={aujourdhui()}
      comptes={comptes.filter((c) => c.genre === 'banque' && c.devise === 'DZD').map((c) => ({ id: c.id, nom: c.nom, principal: c.principal }))}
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
