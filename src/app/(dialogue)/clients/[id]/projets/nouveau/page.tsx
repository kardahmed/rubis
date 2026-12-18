import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormNouvelleMission } from '@/components/FormsMissions'
import { nomBudget } from '@/lib/budgets'
import { lireClient, listerBudgets } from '@/lib/donnees'
import { listerChoixLiens } from '@/lib/donnees-missions'

export const metadata: Metadata = { title: 'Nouveau projet' }

// Nouveau projet d'un client : son nom, ses dates, son devis ou sa facture, son budget Ads, ses pages de départ.
export default async function NouveauProjet({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const client = await lireClient(id)
  if (!client) notFound()
  const [choix, budgets] = await Promise.all([listerChoixLiens(id), listerBudgets(id)])
  const ETAT: Record<string, string> = { ouvert: 'ouvert', termine: 'terminé' }
  return (
    <FormNouvelleMission
      clientId={client.id}
      clientNom={client.nom}
      choix={choix}
      budgets={budgets.filter((b) => b.etat === 'ouvert' || b.etat === 'termine').map((b) => ({ id: b.id, libelle: `${nomBudget(b)}, ${ETAT[b.etat]}` }))}
    />
  )
}
