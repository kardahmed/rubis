import type { Metadata } from 'next'
import { FormMouvement } from '@/components/FormsTresorerie'
import { aujourdhui } from '@/lib/calculs'
import { compteEspeces, lireTresorerie } from '@/lib/donnees-tresorerie'
import { etatCompte } from '@/lib/tresorerie'

export const metadata: Metadata = { title: 'Nouveau mouvement' }

export default async function NouveauMouvement() {
  await compteEspeces()
  const t = await lireTresorerie()
  const travail = Object.fromEntries(t.comptes.map((c) => [c.id, etatCompte(c, t.mouvements, t.paiements, t.soldes).travail]))
  return <FormMouvement comptes={t.comptes} travail={travail} jour={aujourdhui()} />
}
