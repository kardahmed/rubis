import Page from '@/app/(espace)/espace/page'
import { definirVue } from '@/lib/vue-client'

// L'entrée de la vue : l'accueil « Mon espace » (maquette validée le 21/12/2026), comme le client le voit en arrivant.
export default async function EntreeVueClient({ params }: { params: Promise<{ client: string }> }) {
  definirVue((await params).client)
  return <Page />
}
