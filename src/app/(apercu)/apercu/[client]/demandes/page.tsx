import Page from '@/app/(espace)/espace/demandes/page'
import { definirVue } from '@/lib/vue-client'

// Sa page « Mes demandes », dans la vue client de sa fiche.
export default async function VueDemandes({ params }: { params: Promise<{ client: string }> }) {
  definirVue((await params).client)
  return <Page />
}
