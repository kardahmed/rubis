import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormNouveauProjetGroupe } from '@/components/FormsMissions'
import { nomBudget } from '@/lib/budgets'
import { lireGroupe, listerBudgets, listerClientsDuGroupe } from '@/lib/donnees'
import { listerChoixLiens } from '@/lib/donnees-missions'

export const metadata: Metadata = { title: 'Nouveau projet' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Nouveau projet depuis la fiche d'un groupe (validé le 31/12/2026) : la fenêtre demande la société, puis le reste comme
// depuis la fiche d'un client. « societe » : celle du filtre, déjà choisie.
export default async function NouveauProjetGroupe({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  const [groupe, societes] = await Promise.all([lireGroupe(id), listerClientsDuGroupe(id)])
  if (!groupe || !societes.length) notFound()
  const ETAT: Record<string, string> = { ouvert: 'ouvert', termine: 'terminé' }
  const choix = await Promise.all(
    societes.map(async (s) => {
      const [liens, budgets] = await Promise.all([listerChoixLiens(s.id), listerBudgets(s.id)])
      return { id: s.id, nom: s.nom, choix: liens, budgets: budgets.filter((b) => b.etat === 'ouvert' || b.etat === 'termine').map((b) => ({ id: b.id, libelle: `${nomBudget(b)}, ${ETAT[b.etat]}` })) }
    }),
  )
  const demandee = un(sp.societe)
  const defaut = societes.some((s) => s.id === demandee) ? demandee : societes.length === 1 ? societes[0].id : ''
  return <FormNouveauProjetGroupe groupeNom={groupe.nom} societes={choix} defaut={defaut} retour={`/clients/groupe/${groupe.id}?onglet=planning&vue=projets${defaut && societes.length > 1 ? `&societe=${defaut}` : ''}`} />
}
