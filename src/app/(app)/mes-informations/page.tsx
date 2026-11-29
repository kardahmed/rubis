import type { Metadata } from 'next'
import { FormInfos } from '@/components/FormInfos'
import { lireProfil } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Mes informations' }

export default async function MesInformations() {
  const profil = await lireProfil()
  return <FormInfos profil={profil} />
}
