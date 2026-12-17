import Page from '@/app/(espace)/espace/devis/page'
import { definirVue } from '@/lib/vue-client'

// Sa page « Devis et bons de commande », dans la vue client de sa fiche.
export default async function VueDevis({ params }: { params: Promise<{ client: string }> }) {
  definirVue((await params).client)
  return <Page />
}
