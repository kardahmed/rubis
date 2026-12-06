import type { Metadata } from 'next'
import { FormSortie } from '@/components/FormsTresorerie'
import { aujourdhui } from '@/lib/calculs'
import { listerProjets } from '@/lib/donnees-projets'
import { choixBC, choixFactures, compteEspeces, listerComptes } from '@/lib/donnees-tresorerie'

export const metadata: Metadata = { title: 'Nouvelle sortie' }

export default async function NouvelleSortie() {
  await compteEspeces()
  const [comptes, bcs, projets, factures] = await Promise.all([listerComptes(), choixBC(), listerProjets(), choixFactures()])
  return <FormSortie comptes={comptes} bcs={bcs} jour={aujourdhui()} projets={projets} factures={factures} />
}
