import type { Metadata } from 'next'
import { FormFrais } from '@/components/FormFrais'

export const metadata: Metadata = { title: 'Ajouter un abonnement' }

export default function NouveauFrais() {
  return <FormFrais />
}
