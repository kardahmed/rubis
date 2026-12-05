import type { Metadata } from 'next'
import { FormClientLlc } from '@/components/FormsLlc'

export const metadata: Metadata = { title: 'Nouveau client de la LLC' }

export default function NouveauClientLlc() {
  return <FormClientLlc />
}
