import type { Metadata } from 'next'
import { Releve } from '@/components/Releve'
import { jourCourant } from '@/lib/jour'

export const metadata: Metadata = { title: 'Relevé bancaire' }

// Relevé bancaire : on dépose le PDF, Rubis propose les paiements reçus et range les frais.
export default async function PageReleve() {
  return <Releve jour={await jourCourant()} />
}
