import type { Metadata } from 'next'
import { EditeurDevisLlc } from '@/components/EditeurDevisLlc'
import { aujourdhui } from '@/lib/calculs'
import { lireLlc, listerClientsLlc } from '@/lib/donnees-llc'
import { numeroDevisSuivant } from '@/lib/llc'

export const metadata: Metadata = { title: 'Nouveau devis de la LLC' }

export default async function NouveauDevisLlc({ searchParams }: { searchParams: Promise<{ client?: string | string[] }> }) {
  const [clients, llc, sp] = await Promise.all([listerClientsLlc(), lireLlc(), searchParams])
  return <EditeurDevisLlc clients={clients} prochain={numeroDevisSuivant(llc)} jour={aujourdhui()} clientDepart={typeof sp.client === 'string' ? sp.client : undefined} />
}
