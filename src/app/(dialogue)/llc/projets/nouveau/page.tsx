import type { Metadata } from 'next'
import { FormNouveauProjet } from '@/components/FormsProjets'

export const metadata: Metadata = { title: 'Nouveau projet' }

// Les mêmes projets que l'auto-entreprise, ouverts depuis la LLC : on y revient après.
export default function NouveauProjetLlc() {
  return <FormNouveauProjet base="/llc/projets" />
}
