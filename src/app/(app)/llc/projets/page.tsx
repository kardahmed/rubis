import type { Metadata } from 'next'
import { ListeProjets } from '@/components/PagesProjets'

export const metadata: Metadata = { title: 'Projets' }

// Les projets, vus du côté de la LLC : les mêmes que côté auto-entreprise (ils reçoivent l'argent des deux).
export default function ProjetsLlc() {
  return <ListeProjets base="/llc/projets" />
}
