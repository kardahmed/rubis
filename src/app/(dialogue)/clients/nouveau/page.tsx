import type { Metadata } from 'next'
import { FormClient } from '@/components/FormClient'
import { listerGroupes } from '@/lib/donnees'
import { lectureActive } from '@/lib/lecture'

export const metadata: Metadata = { title: 'Nouveau client' }

export default async function NouveauClient({ searchParams }: { searchParams: Promise<{ groupe?: string | string[] }> }) {
  const { groupe } = await searchParams
  const [lecture, groupes] = await Promise.all([lectureActive(), listerGroupes()])
  return (
    <>
      <h1>Nouveau client</h1>
      <FormClient lecture={lecture} groupes={groupes} groupeInitial={Array.isArray(groupe) ? groupe[0] : groupe} />
    </>
  )
}
