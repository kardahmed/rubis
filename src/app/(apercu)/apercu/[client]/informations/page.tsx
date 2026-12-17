import Page from '@/app/(espace)/espace/informations/page'
import { definirVue } from '@/lib/vue-client'

// Sa page « Informations et accès », dans la vue client de sa fiche.
export default async function VueInformations({ params }: { params: Promise<{ client: string }> }) {
  definirVue((await params).client)
  return <Page />
}
