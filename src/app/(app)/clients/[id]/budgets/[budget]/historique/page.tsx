import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { HistoriquePlan, lignesHistorique } from '@/components/HistoriquePlan'
import { Remarque } from '@/components/plan'
import { Entete } from '@/components/ui'
import { nomBudget } from '@/lib/budgets'
import { lireBudget, lireClient, lireHistoriquePlan, listerCampagnes } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Historique du plan média' }

// L'historique détaillé du plan média d'un client d'agence (écran 23) : je vois tout, avec ce que l'agence en voit.
export default async function HistoriqueDuPlan({ params }: { params: Promise<{ id: string; budget: string }> }) {
  const { id, budget: budgetId } = await params
  const [client, budget, campagnes, historique] = await Promise.all([lireClient(id), lireBudget(budgetId), listerCampagnes(budgetId), lireHistoriquePlan(budgetId)])
  if (!client || !budget || budget.client_id !== client.id || !client.agence_id) notFound()
  const agence = await lireClient(client.agence_id)
  const nomAgence = agence ? (agence.contact ? `${agence.contact}, ${agence.nom}` : agence.nom) : 'L’agence'
  return (
    <>
      <Entete
        retour={{ href: `/clients/${client.id}/budgets/${budget.id}`, label: 'Plan média' }}
        titre="Historique du plan média"
        sous={`${agence?.nom ?? 'Agence'}, pour ${client.nom}. Bon de commande ${nomBudget(budget)}.`}
      />
      <section className="pile">
        <h2>Toutes les modifications</h2>
        <HistoriquePlan lignes={lignesHistorique(historique.lignes, historique.demandes, campagnes)} qui={{ ahmad: 'Toi', agence: nomAgence }} avecVu />
      </section>
      <Remarque>L’agence voit les mêmes lignes, sauf celles qui te concernent seul : tes comptes pub, tes coûts et ton vrai budget.</Remarque>
      <Remarque>L’historique ne peut être ni modifié ni effacé.</Remarque>
    </>
  )
}
