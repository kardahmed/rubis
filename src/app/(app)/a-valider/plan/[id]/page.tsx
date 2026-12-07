import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { VerifierPlanAgence } from '@/components/VerifierPlanAgence'
import { coutReel, depenseDe, limiteDe, resultatDe, trimestreDe, trouverObjectif } from '@/lib/ads'
import { calculerBudget, nomBudget } from '@/lib/budgets'
import { aujourdhui, jourDe } from '@/lib/calculs'
import { controlerLiens } from '@/lib/controle-liens'
import { lirePlanRecu, lireProfil, listerAcces, listerCampagnes, listerComptesPub, listerCouts, listerToutesCampagnes } from '@/lib/donnees'
import { lirePlan } from '@/lib/plan-agence'
import { audiencesDuClient } from '@/lib/donnees-audiences'

export const metadata: Metadata = { title: 'Plan média à vérifier' }

// Le plan média envoyé par une agence partenaire, à vérifier (écrans 22 et 22 bis). Rubis le relit et le contrôle d'abord,
// puis appelle chaque lien de destination et chaque dossier de créatif une fois.
export default async function VerifierPlan({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const recu = await lirePlanRecu(id)
  if (!recu) notFound()
  const { plan, budget, client, agence } = recu
  if (plan.etat !== 'envoye') redirect('/a-valider')
  const [profil, comptes, couts, toutes, acces, deja] = await Promise.all([lireProfil(), listerComptesPub(), listerCouts(trimestreDe(aujourdhui())), listerToutesCampagnes(), listerAcces(client.id), listerCampagnes(budget.id)])
  const lu = lirePlan(plan.brut, { niveau: plan.niveau, plateformes: client.plateformes, limites: profil.limites_ads, budget: budget.budget }, true)
  const campagnes = 'erreur' in lu ? plan.campagnes : lu.campagnes
  const bloque = 'erreur' in lu ? `${lu.erreur}` : budget.etat !== 'ouvert' ? 'ce bon de commande n’est pas ouvert.' : deja.length > 0 ? 'ce bon de commande a déjà des campagnes.' : null

  // Le coût déjà connu pour ce client, par objectif : le dernier coût réel constaté, sinon le dernier coût saisi.
  const historique: Record<string, { cout: number; reel: boolean; campagne: string }> = {}
  for (const c of toutes.filter((x) => x.budget.client_id === client.id)) {
    const reel = coutReel(depenseDe(c), resultatDe(c), Boolean(trouverObjectif(c.objectif)?.cpm))
    const avant = historique[c.objectif]
    if (!avant || (!avant.reel && reel !== null)) historique[c.objectif] = { cout: reel !== null ? Math.round(reel * 10000) / 10000 : c.cout, reel: reel !== null, campagne: c.nom }
  }
  const duClient = await audiencesDuClient(client.id)
  const { dollars } = calculerBudget({ budget: budget.budget, commission_pct: budget.commission_pct, part_pct: budget.part_pct, taux: budget.taux, transaction_pct: budget.transaction_pct })

  // Chaque lien et chaque dossier, appelés une seule fois.
  const verifier = await controlerLiens(
    campagnes.flatMap((c) => [
      { url: c.lien_url, genre: 'lien' as const },
      { url: c.drive_url, genre: 'creatif' as const },
      ...c.adsets.flatMap((a) => a.ads.flatMap((x) => [{ url: x.lien_url, genre: 'lien' as const }, { url: x.drive_url, genre: 'creatif' as const }])),
    ]),
  )
  const controles = campagnes.map((c) => ({
    acces: Boolean(acces.find((a) => a.plateforme === c.plateforme)?.recu_le),
    tracking: Boolean(client.tracking_ok_le),
    lien: verifier('lien', c.lien_url),
    drive: verifier('creatif', c.drive_url),
    ads: c.adsets.map((a) => a.ads.map((x) => ({ lien: verifier('lien', x.lien_url), drive: verifier('creatif', x.drive_url) }))),
  }))

  return (
    <VerifierPlanAgence
      planId={plan.id}
      agence={agence.nom}
      client={client.nom}
      bc={{ nom: nomBudget(budget), budget: budget.budget, dollars, commission: budget.commission_pct, part: budget.part_pct, taux: budget.taux }}
      envoyeLe={plan.envoye_le ? jourDe(plan.envoye_le) : null}
      niveau={plan.niveau}
      campagnes={campagnes}
      bcNom={nomBudget(budget)}
      jour={plan.cree_le}
      comptes={comptes.filter((c) => !c.client_id && !c.ferme_le).map((c) => ({ id: c.id, nom: c.nom, devise: c.devise_meta ?? c.devise, plateforme: c.plateforme }))}
      couts={couts.map((c) => ({ compte_id: c.compte_id, objectif: c.objectif, cout: c.cout }))}
      historique={historique}
      controles={controles}
      maxAds={campagnes.map((c) => limiteDe(profil.limites_ads, c.plateforme)[1])}
      bloque={bloque}
      clientId={client.id}
      audiences={duClient.audiences}
      ciblages={duClient.ciblages}
    />
  )
}
