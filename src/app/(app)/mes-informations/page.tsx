import type { Metadata } from 'next'
import { FormInfos } from '@/components/FormInfos'
import { lireProfil } from '@/lib/donnees'
import { lectureActive } from '@/lib/lecture'

export const metadata: Metadata = { title: 'Mes informations' }

export default async function MesInformations() {
  const [profil, lecture] = await Promise.all([lireProfil(), lectureActive()])
  return <FormInfos profil={profil} lecture={lecture} />
}
