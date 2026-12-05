import type { Metadata } from 'next'
import { FormAchat } from '@/components/FormsTresorerie'
import { aujourdhui } from '@/lib/calculs'
import { choixBC, compteEspeces, listerComptes } from '@/lib/donnees-tresorerie'

export const metadata: Metadata = { title: 'Acheter des devises' }

export default async function AchatDevises() {
  await compteEspeces()
  const [comptes, bcs] = await Promise.all([listerComptes(), choixBC()])
  return <FormAchat comptes={comptes} bcs={bcs} jour={aujourdhui()} />
}
