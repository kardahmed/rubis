import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { FormNegociation } from '@/components/FormNegociation'
import { aujourdhui, jourDe } from '@/lib/calculs'
import { lireDevis, lireSuiviDevis } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Le client négocie' }

// « Le client négocie » : seulement sur un devis envoyé ou déjà en négociation.
export default async function NegocierDevis({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [devis, suivi] = await Promise.all([lireDevis(id), lireSuiviDevis(id)])
  if (!devis) notFound()
  if (devis.statut !== 'envoye' && devis.statut !== 'negociation') redirect(`/devis/${devis.id}`)
  const derniere = suivi.versions.at(-1)

  return (
    <FormNegociation
      devis={{ id: devis.id, numero: devis.numero }}
      jour={aujourdhui()}
      version={derniere ? { numero: derniere.numero, date: jourDe(derniere.envoyee_le), total: derniere.total } : null}
    />
  )
}
