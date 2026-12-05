import type { Metadata } from 'next'
import { FormDepenseLlc } from '@/components/FormsTresorerieLlc'
import { aujourdhui } from '@/lib/calculs'
import { lireTresorerieLlc } from '@/lib/donnees-llc'
import { listerProjets } from '@/lib/donnees-projets'
import { etatCompteLlc } from '@/lib/tresorerie-llc'

export const metadata: Metadata = { title: 'Nouvelle dépense de la LLC' }

export default async function DepenseLlc() {
  const [t, projets] = await Promise.all([lireTresorerieLlc(), listerProjets()])
  const argent = Object.fromEntries(t.comptes.map((c) => [c.id, etatCompteLlc(c, t.mouvements, t.reglements, t.soldes).travail]))
  return <FormDepenseLlc comptes={t.comptes} argent={argent} jour={aujourdhui()} projets={projets} />
}
