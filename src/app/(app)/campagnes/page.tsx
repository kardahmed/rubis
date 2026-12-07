import { redirect } from 'next/navigation'

// « Toutes les campagnes » est devenu Media buying (ce qui est chez Meta) et Media planning (le plan des bons de commande).
export default function ToutesLesCampagnes() {
  redirect('/media-buying')
}
