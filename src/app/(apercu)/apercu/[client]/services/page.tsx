import Page from '@/app/(espace)/espace/services/page'
import { definirVue } from '@/lib/vue-client'

// Sa page « Services », dans la vue client de sa fiche.
export default async function VueServices({ params }: { params: Promise<{ client: string }> }) {
  definirVue((await params).client)
  return <Page />
}
