import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormNouvelleMission } from '@/components/FormsMissions'
import { lireGroupe, listerClientsDuGroupe } from '@/lib/donnees'
import { budgetsDuProjet, listerChoixDuGroupe } from '@/lib/donnees-missions'

export const metadata: Metadata = { title: 'Nouveau projet' }

// Nouveau projet d'un groupe : il est au nom du groupe (demandé le 01/01/2027), sans société à choisir. Le devis, la facture ou
// le budget choisi dit à quelle société il se rattache pour le fisc.
export default async function NouveauProjetGroupe({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [groupe, toutes] = await Promise.all([lireGroupe(id), listerClientsDuGroupe(id)])
  const societes = toutes.filter((s) => !s.en_llc)
  if (!groupe || !societes.length) notFound()
  const [choix, budgets] = await Promise.all([listerChoixDuGroupe(societes), budgetsDuProjet(societes, null)])
  return <FormNouvelleMission clientId={societes[0].id} clientNom={groupe.nom} choix={choix} budgets={budgets} retour={`/clients/groupe/${groupe.id}?onglet=planning&vue=projets`} />
}
