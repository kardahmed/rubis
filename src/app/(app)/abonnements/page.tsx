import type { Metadata } from 'next'
import { CorpsAbonnements } from './corps'

export const metadata: Metadata = { title: 'Abonnements clients' }

export default async function Abonnements({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <CorpsAbonnements sp={await searchParams} />
}
