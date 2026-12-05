import type { Metadata } from 'next'
import { FicheProjet } from '@/components/PagesProjets'

export const metadata: Metadata = { title: 'Projet' }

// La page d'un projet : ce qui est rentré (les paiements de ses factures), ce qui est sorti, et ce qu'il te rapporte.
export default async function PageProjet({ params }: { params: Promise<{ id: string }> }) {
  return <FicheProjet id={(await params).id} base="/projets" />
}
