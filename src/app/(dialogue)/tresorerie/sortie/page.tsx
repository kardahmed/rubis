import type { Metadata } from 'next'
import { FormSortie } from '@/components/FormsTresorerie'
import { aujourdhui } from '@/lib/calculs'
import { listerProjets } from '@/lib/donnees-projets'
import { choixBC, compteEspeces, listerComptes } from '@/lib/donnees-tresorerie'

export const metadata: Metadata = { title: 'Nouvelle sortie' }

export default async function NouvelleSortie() {
  await compteEspeces()
  const [comptes, bcs, projets] = await Promise.all([listerComptes(), choixBC(), listerProjets()])
  return <FormSortie comptes={comptes} bcs={bcs} jour={aujourdhui()} projets={projets} />
}
