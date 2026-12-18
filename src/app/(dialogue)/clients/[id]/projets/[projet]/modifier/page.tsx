import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormModifierMission } from '@/components/FormsMissions'
import { nomBudget } from '@/lib/budgets'
import { listerBudgets } from '@/lib/donnees'
import { listerChoixLiens } from '@/lib/donnees-missions'
import { lireMission } from '@/lib/donnees-missions'
import { retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Modifier le projet' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Modifier un projet : nom, dates, statut, devis ou facture, budget Ads.
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  const [choix, budgets] = await Promise.all([listerChoixLiens(id), listerBudgets(id)])
  const ETAT: Record<string, string> = { ouvert: 'ouvert', termine: 'terminé' }
  const retour = retourDepuis(id, m.id, un(sp.depuis))
  return (
    <FormModifierMission
      m={m}
      choix={choix}
      budgets={budgets.filter((b) => b.etat === 'ouvert' || b.etat === 'termine' || b.id === m.budget_id).map((b) => ({ id: b.id, libelle: `${nomBudget(b)}, ${ETAT[b.etat] ?? b.etat}` }))}
      retour={retour}
    />
  )
}
