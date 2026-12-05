import type { Metadata } from 'next'
import { EditeurFactureLlc } from '@/components/EditeurFactureLlc'
import { aujourdhui } from '@/lib/calculs'
import { lireLlc, listerClientsLlc } from '@/lib/donnees-llc'
import { listerProjets } from '@/lib/donnees-projets'
import { numeroSuivant } from '@/lib/llc'

export const metadata: Metadata = { title: 'Nouvelle facture de la LLC' }

export default async function NouvelleFactureLlc() {
  const [clients, projets, llc] = await Promise.all([listerClientsLlc(), listerProjets(), lireLlc()])
  return <EditeurFactureLlc clients={clients} projets={projets} prochain={numeroSuivant(llc)} jour={aujourdhui()} />
}
