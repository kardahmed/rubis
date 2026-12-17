import type { Metadata } from 'next'
import { CorpsDevis } from './corps'

export const metadata: Metadata = { title: 'Devis' }

export default async function ListeDevis({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <CorpsDevis sp={await searchParams} />
}
