import type { Metadata } from 'next'
import { FormMouvementLlc } from '@/components/FormsTresorerieLlc'
import { aujourdhui } from '@/lib/calculs'
import { lireTresorerieLlc } from '@/lib/donnees-llc'
import { etatCompteLlc } from '@/lib/tresorerie-llc'

export const metadata: Metadata = { title: 'Nouveau mouvement de la LLC' }

export default async function MouvementLlc() {
  const t = await lireTresorerieLlc()
  const argent = Object.fromEntries(t.comptes.map((c) => [c.id, etatCompteLlc(c, t.mouvements, t.reglements, t.soldes).travail]))
  return <FormMouvementLlc comptes={t.comptes} argent={argent} jour={aujourdhui()} />
}
