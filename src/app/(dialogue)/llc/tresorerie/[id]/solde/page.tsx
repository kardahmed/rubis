import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormSoldeLlc } from '@/components/FormsTresorerieLlc'
import { aujourdhui } from '@/lib/calculs'
import { lireTresorerieLlc } from '@/lib/donnees-llc'
import { etatCompteLlc } from '@/lib/tresorerie-llc'

export const metadata: Metadata = { title: 'Mettre à jour le solde' }

export default async function SoldeLlc({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const t = await lireTresorerieLlc()
  const compte = t.comptes.find((c) => c.id === id)
  if (!compte) notFound()
  const etat = etatCompteLlc(compte, t.mouvements, t.reglements, t.soldes)
  return <FormSoldeLlc compte={compte} estime={etat.banque} jour={aujourdhui()} />
}
