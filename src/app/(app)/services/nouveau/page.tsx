import type { Metadata } from 'next'
import { FormService } from '@/components/FormService'

export const metadata: Metadata = { title: 'Nouveau service' }

export default function NouveauService() {
  return <FormService />
}
