import Page from '@/app/(espace)/espace/abonnements/page'
import { definirVue } from '@/lib/vue-client'

// Sa page « Abonnements », dans la vue client de sa fiche.
export default async function VueAbonnements({ params }: { params: Promise<{ client: string }> }) {
  definirVue((await params).client)
  return <Page />
}
