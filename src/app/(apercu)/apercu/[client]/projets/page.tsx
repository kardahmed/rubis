import Page from '@/app/(espace)/espace/projets/page'
import { definirVue } from '@/lib/vue-client'

// Ses projets, dans la vue client de sa fiche.
export default async function VueProjets({ params }: { params: Promise<{ client: string }> }) {
  definirVue((await params).client)
  return <Page />
}
