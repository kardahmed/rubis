import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormModifierMission } from '@/components/FormsMissions'
import { societesDuGroupe } from '@/lib/donnees'
import { budgetsDuProjet, lireMission, listerChoixDuGroupe, listerChoixLiens } from '@/lib/donnees-missions'
import { retourDepuis } from '@/lib/missions'

export const metadata: Metadata = { title: 'Modifier le projet' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Modifier un projet : nom, dates, statut, devis ou facture, budget Ads.
export default async function Fenetre({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  const m = await lireMission(projet, id)
  if (!m) notFound()
  // Un projet de groupe peut se relier au devis ou à la facture de n'importe laquelle de ses sociétés.
  const societes = (await societesDuGroupe(id)).filter((s) => s.id === id || !s.en_llc)
  const [choix, budgets] = await Promise.all([societes.length > 1 ? listerChoixDuGroupe(societes) : listerChoixLiens(id), budgetsDuProjet(societes, m.budget_id)])
  const retour = retourDepuis(id, m.id, un(sp.depuis))
  return (
    <FormModifierMission
      m={m}
      choix={choix}
      budgets={budgets}
      retour={retour}
    />
  )
}
