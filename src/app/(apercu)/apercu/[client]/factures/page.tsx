import Page from '@/app/(espace)/espace/factures/page'
import { definirVue } from '@/lib/vue-client'

// Sa page « Factures et paiements », dans la vue client de sa fiche.
export default async function VueFactures({ params }: { params: Promise<{ client: string }> }) {
  definirVue((await params).client)
  return <Page />
}
