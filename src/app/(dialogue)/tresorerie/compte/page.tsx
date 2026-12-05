import type { Metadata } from 'next'
import { FormCompte } from '@/components/FormsTresorerie'

export const metadata: Metadata = { title: 'Ajouter un compte' }

export default function NouveauCompte() {
  return <FormCompte />
}
