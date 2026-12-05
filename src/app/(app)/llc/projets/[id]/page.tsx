import type { Metadata } from 'next'
import { FicheProjet } from '@/components/PagesProjets'

export const metadata: Metadata = { title: 'Projet' }

export default async function ProjetLlc({ params }: { params: Promise<{ id: string }> }) {
  return <FicheProjet id={(await params).id} base="/llc/projets" />
}
