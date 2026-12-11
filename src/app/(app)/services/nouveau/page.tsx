import type { Metadata } from 'next'
import { FormService } from '@/components/FormService'
import { lireProfil, listerServices } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Nouveau service' }

export default async function NouveauService() {
  const [profil, services] = await Promise.all([lireProfil(), listerServices()])
  return <FormService activites={profil.activites} codes={services.map((s) => s.code)} />
}
