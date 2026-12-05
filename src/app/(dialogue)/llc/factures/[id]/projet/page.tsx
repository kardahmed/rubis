import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormProjetFacture } from '@/components/FormsProjets'
import { lireFactureLlc } from '@/lib/donnees-llc'
import { listerProjets, projetOuAgence } from '@/lib/donnees-projets'

export const metadata: Metadata = { title: 'Projet de la facture' }

export default async function ProjetFactureLlc({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [facture, projets] = await Promise.all([lireFactureLlc(id), listerProjets()])
  if (!facture || facture.statut !== 'validee') notFound()
  return <FormProjetFacture llc facture={{ id: facture.id, numero: facture.numero ?? '', client_nom: facture.client_nom }} projets={projets} projetId={projetOuAgence(facture.projet_id, projets)} />
}
