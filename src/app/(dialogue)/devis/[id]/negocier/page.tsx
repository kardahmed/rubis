import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { FormNegociation } from '@/components/FormNegociation'
import { aujourdhui, jourDe } from '@/lib/calculs'
import { estIdentifiant, lireDevis, lireSuiviDevis, listerFactures } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Le client négocie' }

// « Le client négocie » : seulement sur un devis envoyé ou déjà en négociation.
export default async function NegocierDevis({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [devis, suivi, factures] = await Promise.all([lireDevis(id), lireSuiviDevis(id), estIdentifiant(id) ? listerFactures({ devisId: id, brouillons: true }) : Promise.resolve([])])
  if (!devis) notFound()
  // Un devis accepté se rouvre tant qu'aucune facture n'en est sortie : le client ajoute des services.
  const rouvert = devis.statut === 'accepte' && !factures.length
  if (devis.statut !== 'envoye' && devis.statut !== 'negociation' && !rouvert) redirect(`/devis/${devis.id}`)
  const derniere = suivi.versions.at(-1)

  return (
    <FormNegociation
      devis={{ id: devis.id, numero: devis.numero }}
      accepte={rouvert}
      jour={aujourdhui()}
      version={derniere ? { numero: derniere.numero, date: jourDe(derniere.envoyee_le), total: derniere.total } : null}
    />
  )
}
