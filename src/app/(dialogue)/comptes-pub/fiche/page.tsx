import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormComptePub } from '@/components/FormComptePub'
import { lireComptePub } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Compte pub' }

// Ajouter un compte pub, ou modifier celui dont l'identifiant est donné (?id=…).
export default async function FicheComptePub({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const { id } = await searchParams
  if (typeof id !== 'string') return <FormComptePub />
  const compte = await lireComptePub(id)
  if (!compte) notFound()
  return <FormComptePub compte={compte} />
}
