import Page from '@/app/(espace)/espace/devis/page'
import { definirVue } from '@/lib/vue-client'

// Sa page « Devis et bons de commande », dans la vue client de sa fiche.
export default async function VueDevis({ params, searchParams }: { params: Promise<{ client: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  definirVue((await params).client)
  return <Page searchParams={searchParams} />
}
