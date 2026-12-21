import Page from '@/app/(espace)/espace/factures/page'
import { definirVue } from '@/lib/vue-client'

// Sa page « Factures et paiements », dans la vue client de sa fiche.
export default async function VueFactures({ params, searchParams }: { params: Promise<{ client: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  definirVue((await params).client)
  return <Page searchParams={searchParams} />
}
