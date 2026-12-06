import type { Metadata } from 'next'
import { FormNouveauPret } from '@/components/FormsPrets'

export const metadata: Metadata = { title: 'Nouveau prêt' }

export default function NouveauPret() {
  return <FormNouveauPret />
}
