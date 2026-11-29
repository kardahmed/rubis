import type { Metadata } from 'next'
import { FormClient } from '@/components/FormClient'
import { lectureActive } from '@/lib/lecture'

export const metadata: Metadata = { title: 'Nouveau client' }

export default async function NouveauClient() {
  const lecture = await lectureActive()
  return (
    <>
      <h1>Nouveau client</h1>
      <FormClient lecture={lecture} />
    </>
  )
}
