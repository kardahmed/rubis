import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { FormRemboursement } from '@/components/FormsPrets'
import { aujourdhui } from '@/lib/calculs'
import { lirePret } from '@/lib/donnees-prets'

export const metadata: Metadata = { title: 'Remboursement' }

// « Remboursement » depuis la ligne d'un prêt : le montant part de ce qui reste.
export default async function Remboursement({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const pret = await lirePret(id)
  if (!pret) notFound()
  if (pret.reste <= 0) redirect('/prets')
  return <FormRemboursement pret={pret} jour={aujourdhui()} />
}
