import type { Metadata } from 'next'
import { FormClient } from '@/components/FormClient'

export const metadata: Metadata = { title: 'Nouveau client' }

export default function NouveauClient() {
  return (
    <>
      <h1>Nouveau client</h1>
      <FormClient />
    </>
  )
}
