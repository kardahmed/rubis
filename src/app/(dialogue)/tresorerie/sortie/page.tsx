import type { Metadata } from 'next'
import { FormSortie } from '@/components/FormsTresorerie'
import { aujourdhui } from '@/lib/calculs'
import { choixBC, compteEspeces, listerComptes } from '@/lib/donnees-tresorerie'

export const metadata: Metadata = { title: 'Nouvelle sortie' }

export default async function NouvelleSortie() {
  await compteEspeces()
  const [comptes, bcs] = await Promise.all([listerComptes(), choixBC()])
  return <FormSortie comptes={comptes} bcs={bcs} jour={aujourdhui()} />
}
