import type { Metadata } from 'next'
import { CorpsMediaBuying, type ParamsBuying } from './corps'

export const metadata: Metadata = { title: 'Media buying' }

// Media buying : tout ce qui est chez Meta, comme dans le gestionnaire de pubs. Le corps sert aussi à l'onglet Ads de la fiche d'un client.
export default async function MediaBuying({ searchParams }: { searchParams: Promise<ParamsBuying> }) {
  return <CorpsMediaBuying sp={await searchParams} />
}
