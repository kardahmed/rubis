import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormProjetFacture } from '@/components/FormsProjets'
import { lireFacture } from '@/lib/donnees'
import { listerProjets, projetOuAgence } from '@/lib/donnees-projets'

export const metadata: Metadata = { title: 'Projet de la facture' }

export default async function ProjetFacture({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [facture, projets] = await Promise.all([lireFacture(id), listerProjets()])
  if (!facture) notFound()
  return <FormProjetFacture facture={{ id: facture.id, numero: facture.numero ?? 'brouillon', client_nom: facture.client_nom }} projets={projets} projetId={projetOuAgence(facture.projet_id, projets)} />
}
