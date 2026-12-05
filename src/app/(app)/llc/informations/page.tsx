import type { Metadata } from 'next'
import { FormInfosLlc } from '@/components/FormsLlc'
import { lireLlc } from '@/lib/donnees-llc'

export const metadata: Metadata = { title: 'Informations de la LLC' }

export default async function InformationsLlc() {
  return <FormInfosLlc llc={await lireLlc()} />
}
