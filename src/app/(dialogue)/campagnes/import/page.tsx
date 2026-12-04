import type { Metadata } from 'next'
import { ImportResultats, type AdConnue } from '@/components/ImportResultats'
import { nomAd, trouverObjectif } from '@/lib/ads'
import { aujourdhui } from '@/lib/calculs'
import { listerComptesPub, listerToutesCampagnes } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Importer des résultats' }

// Importer les résultats par fichier : une ligne par ad, reconnue par son nom composé.
export default async function Import() {
  const [comptes, campagnes] = await Promise.all([listerComptesPub(), listerToutesCampagnes()])
  const ads: AdConnue[] = campagnes.flatMap((c) =>
    c.adsets.flatMap((a) =>
      a.ads.map((x) => ({ id: x.id, nom: nomAd(c.nom, a.ordre, x.ordre), compte_id: c.compte_id, campagne: c.id, resultats: trouverObjectif(c.objectif)?.resultats ?? '' })),
    ),
  )
  // Seuls les comptes qui portent des ads sont proposés.
  const utiles = comptes.filter((c) => ads.some((a) => a.compte_id === c.id))
  return <ImportResultats comptes={utiles} ads={ads} jour={aujourdhui()} />
}
