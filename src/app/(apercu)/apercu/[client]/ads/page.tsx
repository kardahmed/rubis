import Page from '@/app/(espace)/espace/ads/page'
import { definirVue } from '@/lib/vue-client'

// Sa page Ads, dans la vue client de sa fiche.
export default async function VueAds({ params, searchParams }: { params: Promise<{ client: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  definirVue((await params).client)
  return <Page searchParams={searchParams} />
}
