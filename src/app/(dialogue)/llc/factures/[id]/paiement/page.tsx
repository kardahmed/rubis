import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormPaiementLlc } from '@/components/FormsTresorerieLlc'
import { aujourdhui } from '@/lib/calculs'
import { lireFactureLlc, listerComptesLlc } from '@/lib/donnees-llc'
import { etatFactureLlc } from '@/lib/llc'

export const metadata: Metadata = { title: 'Enregistrer un paiement' }

export default async function PaiementLlc({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [facture, comptes] = await Promise.all([lireFactureLlc(id), listerComptesLlc()])
  if (!facture || facture.statut !== 'validee') notFound()
  const jour = aujourdhui()
  const { reste } = etatFactureLlc(facture, jour)
  return (
    <FormPaiementLlc
      facture={{ id: facture.id, numero: facture.numero ?? '', client_nom: facture.client_nom, devise: facture.devise, paiement: facture.paiement, reste }}
      comptes={comptes}
      jour={jour}
    />
  )
}
