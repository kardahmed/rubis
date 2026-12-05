import type { Metadata } from 'next'
import { FormCompteLlc } from '@/components/FormsTresorerieLlc'

export const metadata: Metadata = { title: 'Ajouter un compte de la LLC' }

export default function AjouterCompteLlc() {
  return <FormCompteLlc />
}
