import type { Metadata } from 'next'
import { CorpsFactures } from './corps'

export const metadata: Metadata = { title: 'Factures' }

export default async function Factures({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <CorpsFactures sp={await searchParams} />
}
