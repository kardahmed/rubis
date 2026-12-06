import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { FormFraisFacture } from '@/components/FormsTresorerie'
import { aujourdhui } from '@/lib/calculs'
import { lireFacture } from '@/lib/donnees'
import { compteEspeces, listerComptes } from '@/lib/donnees-tresorerie'

export const metadata: Metadata = { title: 'Ajouter un frais' }

// « Ajouter un frais » sur une facture validée (maquette du 06/12/2026) : une dépense de la trésorerie qui vise la facture.
export default async function AjouterFrais({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const facture = await lireFacture(id)
  if (!facture) notFound()
  if (facture.statut !== 'validee' || !facture.numero) redirect(`/factures/${facture.id}`)
  await compteEspeces()
  const comptes = await listerComptes()
  return <FormFraisFacture facture={{ id: facture.id, numero: facture.numero, client_nom: facture.client_nom }} comptes={comptes} jour={aujourdhui()} />
}
