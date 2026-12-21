import Page from '@/app/(espace)/espace/abonnements/page'
import { definirVue } from '@/lib/vue-client'

// Sa page « Abonnements », dans la vue client de sa fiche.
export default async function VueAbonnements({ params, searchParams }: { params: Promise<{ client: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  definirVue((await params).client)
  return <Page searchParams={searchParams} />
}
