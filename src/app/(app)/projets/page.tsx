import type { Metadata } from 'next'
import { ListeProjets } from '@/components/PagesProjets'

export const metadata: Metadata = { title: 'Projets' }

// Projets : ce que chacun a fait rentrer, ce qu'il a coûté, et ce qu'il te rapporte (décisions du 05/12/2026).
export default function Projets() {
  return <ListeProjets base="/projets" />
}
