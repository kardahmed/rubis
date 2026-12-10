import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormFraisFacture } from '@/components/FormsTresorerie'
import { aujourdhui } from '@/lib/calculs'
import { lireDevis } from '@/lib/donnees'
import { compteEspeces, listerComptes } from '@/lib/donnees-tresorerie'

export const metadata: Metadata = { title: 'Ajouter un frais' }

// « Ajouter un frais » sur un devis (lot 5, maquette validée le 09/12/2026) : lié au devis, même avant la facture.
export default async function AjouterFraisDevis({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const devis = await lireDevis(id)
  if (!devis) notFound()
  await compteEspeces()
  const comptes = await listerComptes()
  return <FormFraisFacture surDevis facture={{ id: devis.id, numero: devis.numero, client_nom: devis.client_nom }} comptes={comptes} jour={aujourdhui()} />
}
