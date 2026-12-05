import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormSolde } from '@/components/FormsTresorerie'
import { aujourdhui } from '@/lib/calculs'
import { lireTresorerie } from '@/lib/donnees-tresorerie'
import { etatCompte } from '@/lib/tresorerie'

export const metadata: Metadata = { title: 'Solde de la banque' }

export default async function SoldeBanque({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const t = await lireTresorerie()
  const compte = t.comptes.find((c) => c.id === id)
  if (!compte) notFound()
  const etat = etatCompte(compte, t.mouvements, t.paiements, t.soldes)
  return <FormSolde compte={compte} travail={etat.travail} banque={etat.banque} jour={aujourdhui()} />
}
