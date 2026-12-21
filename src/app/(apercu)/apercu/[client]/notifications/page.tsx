import Page from '@/app/(espace)/espace/notifications/page'
import { definirVue } from '@/lib/vue-client'

// Ses notifications, dans la vue client de sa fiche (maquette validée le 21/12/2026).
export default async function VueNotifications({ params, searchParams }: { params: Promise<{ client: string }>; searchParams: Promise<{ filtre?: string | string[] }> }) {
  definirVue((await params).client)
  return <Page searchParams={searchParams} />
}
