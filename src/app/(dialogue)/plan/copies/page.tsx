import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormCopies } from '@/components/FormCopies'
import { nomAd, nomAdSet } from '@/lib/ads'
import { lireBudget, lireCampagne } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Dupliquer' }

// Dupliquer un ad set (?campagne=…&adset=…) ou un ad (?campagne=…&ad=…), en une ou plusieurs copies.
export default async function Copies({ searchParams }: { searchParams: Promise<{ campagne?: string | string[]; adset?: string | string[]; ad?: string | string[]; apres?: string | string[] }> }) {
  const { campagne: cId, adset: asId, ad: adId, apres: apresBrut } = await searchParams
  const apres = typeof apresBrut === 'string' ? apresBrut : undefined
  const campagne = typeof cId === 'string' ? await lireCampagne(cId) : null
  if (!campagne) notFound()
  const budget = await lireBudget(campagne.budget_id)
  if (!budget) notFound()
  const retour = `/clients/${budget.client_id}/budgets/${budget.id}/detail`
  if (typeof asId === 'string') {
    const a = campagne.adsets.find((x) => x.id === asId)
    if (!a) notFound()
    return (
      <FormCopies
        quoi="adset"
        id={a.id}
        campagneId={campagne.id}
        nom={nomAdSet(campagne.nom, a.ordre)}
        sous={`Dans la même campagne, avec ses ${a.ads.length} ad${a.ads.length > 1 ? 's' : ''}.`}
        retour={retour}
        apres={apres}
        note={`Chaque copie reprend l’audience, les placements et les ads de l’ad set${campagne.mode === 'abo' ? ', et son budget' : ''}. Elle prend le numéro suivant (_AS${Math.max(...campagne.adsets.map((x) => x.ordre)) + 1}…).`}
      />
    )
  }
  if (typeof adId === 'string') {
    const a = campagne.adsets.find((x) => x.ads.some((y) => y.id === adId))
    const ad = a?.ads.find((y) => y.id === adId)
    if (!a || !ad) notFound()
    return (
      <FormCopies
        quoi="ad"
        id={ad.id}
        campagneId={campagne.id}
        nom={nomAd(campagne.nom, a.ordre, ad.ordre)}
        sous={`Dans le même ad set (Ad set ${a.ordre}).`}
        retour={retour}
        apres={apres}
        note="Chaque copie reprend le créatif, le texte, le titre et le lien de l’ad. Change ensuite ce qui doit différer (le créatif, par exemple)."
      />
    )
  }
  notFound()
}
