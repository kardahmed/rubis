import type { Metadata } from 'next'
import { FormNouveauProjet } from '@/components/FormsProjets'

export const metadata: Metadata = { title: 'Nouveau projet' }

export default function NouveauProjet() {
  return <FormNouveauProjet />
}
