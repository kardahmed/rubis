import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormConnaissance } from '@/components/FormConnaissance'
import { lireConnaissance } from '@/lib/donnees-connaissances'

export const metadata: Metadata = { title: 'Corriger la connaissance' }

// Corriger une connaissance de Nigrou : la fenêtre s'ouvre par-dessus la liste.
export default async function Corriger({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const sp = await searchParams
  const k = await lireConnaissance(typeof sp.id === 'string' ? sp.id : '')
  if (!k) notFound()
  return <FormConnaissance k={k} />
}
