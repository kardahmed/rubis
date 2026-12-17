import { redirect } from 'next/navigation'

// L'entrée de la vue : sa première rubrique.
export default async function EntreeVueClient({ params }: { params: Promise<{ client: string }> }) {
  const { client } = await params
  redirect(`/apercu/${client}/ads`)
}
