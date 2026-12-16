import type { Metadata } from 'next'
import { FormSource } from '@/components/FormSource'
import { iaActive } from '@/lib/nigrou'

export const metadata: Metadata = { title: 'Ajouter une source' }

// Ajouter une source aux connaissances de Nigrou : la fenêtre s'ouvre par-dessus la liste.
export default async function Source() {
  return <FormSource cle={iaActive()} />
}
