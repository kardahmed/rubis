import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormAbonnementPaye } from '@/components/FormsTresorerie'
import { aujourdhui } from '@/lib/calculs'
import { listerFrais } from '@/lib/donnees'
import { listerProjets } from '@/lib/donnees-projets'
import { compteEspeces, listerComptes } from '@/lib/donnees-tresorerie'

export const metadata: Metadata = { title: 'Abonnement payé' }

export default async function AbonnementPaye({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await compteEspeces()
  const [tous, comptes, projets] = await Promise.all([listerFrais(), listerComptes(), listerProjets()])
  const frais = tous.find((f) => f.id === id)
  if (!frais) notFound()
  return <FormAbonnementPaye frais={frais} comptes={comptes} jour={aujourdhui()} projets={projets} />
}
