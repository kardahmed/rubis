import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { FormLierDepenses } from '@/components/FormLierDepenses'
import { lireFacture } from '@/lib/donnees'
import { listerDepensesSansFacture } from '@/lib/donnees-tresorerie'

export const metadata: Metadata = { title: 'Lier une dépense' }

// « Lier une dépense déjà saisie » à une facture validée (maquette du 06/12/2026).
export default async function LierDepense({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const facture = await lireFacture(id)
  if (!facture) notFound()
  if (facture.statut !== 'validee' || !facture.numero) redirect(`/factures/${facture.id}`)
  const depenses = await listerDepensesSansFacture()
  return <FormLierDepenses facture={{ id: facture.id, numero: facture.numero, client_nom: facture.client_nom }} depenses={depenses} />
}
