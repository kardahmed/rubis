import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormCampagne } from '@/components/FormCampagne'
import { clientEtBudget, coutReel, dateDuNom, depenseDe, resultatDe, trimestreDe, trouverObjectif } from '@/lib/ads'
import { calculerBudget, margeUsd, nomBudget } from '@/lib/budgets'
import { aujourdhui } from '@/lib/calculs'
import { listerToutesCampagnes, lireBudget, lireClient, lireCampagne, lireDemande, listerCampagnes, listerComptesPub, listerCouts } from '@/lib/donnees'
import { listerCampagnesMeta } from '@/lib/donnees-campagnes-meta'
import { lireReperes } from '@/lib/donnees-reperes'

export const metadata: Metadata = { title: 'Campagne' }

// Ajouter une campagne à un budget (?budget=…), ou modifier une campagne (?id=…).
export default async function FicheCampagne({ searchParams }: { searchParams: Promise<{ budget?: string | string[]; id?: string | string[]; demande?: string | string[]; apres?: string | string[] }> }) {
  const { budget: budgetId, id, demande: demandeId, apres } = await searchParams
  const campagne = typeof id === 'string' ? await lireCampagne(id) : null
  if (typeof id === 'string' && !campagne) notFound()
  const budget = await lireBudget(campagne?.budget_id ?? (typeof budgetId === 'string' ? budgetId : ''))
  if (!budget || budget.etat !== 'ouvert') notFound()
  const demande = !campagne && typeof demandeId === 'string' ? await lireDemande(demandeId) : null
  const [client, campagnes, comptes, couts, toutes, reperes] = await Promise.all([
    lireClient(budget.client_id),
    listerCampagnes(budget.id),
    listerComptesPub(),
    listerCouts(trimestreDe(aujourdhui())),
    listerToutesCampagnes(),
    // Mes repères maison (ligne 7) : s'ils ne se lisent pas, la fenêtre s'ouvre sans eux.
    listerCampagnesMeta().then(lireReperes).catch(() => null),
  ])
  // Le coût déjà connu pour ce client, par objectif de performance : le dernier coût réel constaté, sinon le dernier coût saisi.
  const historique: Record<string, { cout: number; reel: boolean; campagne: string }> = {}
  for (const c of toutes.filter((x) => x.budget.client_id === budget.client_id && x.id !== campagne?.id)) {
    const reel = coutReel(depenseDe(c), resultatDe(c), Boolean(trouverObjectif(c.objectif)?.cpm))
    const deja = historique[c.objectif]
    // Les campagnes arrivent de la plus récente à la plus ancienne : un coût réel récent passe devant un coût saisi.
    if (!deja || (!deja.reel && reel !== null)) historique[c.objectif] = { cout: reel !== null ? Math.round(reel * 10000) / 10000 : c.cout, reel: reel !== null, campagne: c.nom }
  }
  const { dollars } = calculerBudget({ budget: budget.budget, commission_pct: budget.commission_pct, part_pct: budget.part_pct, taux: budget.taux, transaction_pct: budget.transaction_pct })
  const reste = Math.round((dollars - campagnes.filter((c) => c.id !== campagne?.id).reduce((s, c) => s + c.budget_usd, 0)) * 100) / 100
  return (
    <FormCampagne
      budget={{ id: budget.id, nom: clientEtBudget(client?.nom ?? '', nomBudget(budget)), date: (campagne && dateDuNom(campagne.nom)) ?? aujourdhui(), reste, marge: margeUsd(budget.budget, dollars), retour: `/clients/${budget.client_id}/budgets/${budget.id}` }}
      comptes={comptes.filter((c) => !c.client_id)}
      couts={couts}
      historique={historique}
      campagne={campagne ?? undefined}
      demande={demande && demande.client_id === budget.client_id && demande.etat === 'envoyee' ? demande : undefined}
      ordre={Math.max(0, ...campagnes.map((c) => c.ordre)) + 1}
      apres={typeof apres === 'string' ? apres : undefined}
      reperes={(reperes?.liste ?? []).flatMap((r) => (r.bon !== null && r.cher !== null ? [{ cle: r.cle, bon: r.bon, cher: r.cher, n: r.n, pays: r.pays }] : []))}
      coutsReperes={reperes?.couts ?? {}}
    />
  )
}
