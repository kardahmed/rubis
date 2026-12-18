import Page from '@/app/(espace)/espace/projets/[id]/page'
import { definirVue } from '@/lib/vue-client'

// Un de ses projets, dans la vue client de sa fiche.
export default async function VueProjet({ params, searchParams }: { params: Promise<{ client: string; id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { client, id } = await params
  definirVue(client)
  return <Page params={Promise.resolve({ id })} searchParams={searchParams} />
}
