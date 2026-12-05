import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { TableCampagnesClient } from '@/components/espace'
import { Pastille } from '@/components/pastilles'
import { Remarque } from '@/components/plan'
import { Entete, Icone, Tuiles, classeBouton } from '@/components/ui'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { lireAdsClientAgence, lireClientAgence, lireMonEspace, lirePlanBC, nomBudgetClient } from '@/lib/espace-client'
import { da } from '@/lib/format'
import { ETATS_PLAN } from '@/lib/plan-agence'

export const metadata: Metadata = { title: 'Plan média' }

// Le plan média d'un client de l'agence, bon de commande par bon de commande.
// Fait par mon agence : elle le lit, sans rien accepter. Fait par l'agence (réglée sur « Les campagnes » ou « Tout ») :
// elle le crée, l'envoie, puis le lit une fois accepté.
export default async function PlanClientAgence({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [espace, fiche] = await Promise.all([lireMonEspace(), lireClientAgence(id)])
  if (!espace || espace.client.type !== 'agence' || !fiche) notFound()
  const ads = await lireAdsClientAgence(id)
  const jour = aujourdhui()
  const budgets = ads.budgets.filter((b) => b.etat === 'ouvert' || b.etat === 'termine')
  const auteur = espace.agence?.nom || 'votre agence'
  // Le plan de chaque bon de commande ouvert, et ce que l'agence peut y créer.
  const plans = new Map(await Promise.all(budgets.filter((b) => b.etat === 'ouvert').map(async (b) => [b.id, await lirePlanBC(b.id)] as const)))

  return (
    <>
      <Entete retour={{ href: `/espace/clients/${fiche.client.id}`, label: fiche.client.nom }} titre="Plan média" sous={`Le plan média de ${fiche.client.nom}, bon de commande par bon de commande.`} />
      {budgets.length === 0 && <p className="sous">Aucun bon de commande ouvert pour ce client pour l’instant.</p>}
      {budgets.map((b) => {
        const campagnes = ads.campagnes.filter((c) => c.budget_id === b.id)
        const reparti = campagnes.reduce((s, c) => s + c.budget_da, 0)
        const ctx = plans.get(b.id) ?? null
        const plan = ctx?.plan ?? null
        const peutCreer = Boolean(ctx && (ctx.niveau === 'campagnes' || ctx.niveau === 'tout') && ctx.campagnes === 0 && !plan)
        const page = `/espace/clients/${fiche.client.id}/plan/${b.id}`
        return (
          <section key={b.id} className="pile">
            <div className="ligne entre">
              <h2>
                {nomBudgetClient(b)}, du {dateFr(b.date)}
              </h2>
              {plan ? (
                <Pastille genre={plan.etat === 'accepte' ? 'ok' : plan.etat === 'envoye' ? 'attention' : plan.etat === 'refuse' ? 'alerte' : 'discret'} icone={plan.etat === 'accepte' ? 'coche' : plan.etat === 'envoye' ? 'horloge' : plan.etat === 'refuse' ? 'alerte' : 'crayon'}>
                  Fait par vous : {ETATS_PLAN[plan.etat].toLowerCase()}
                </Pastille>
              ) : (
                campagnes.length > 0 && (
                  <Pastille genre="neutre" icone="coche">
                    Fait par {auteur}
                  </Pastille>
                )
              )}
            </div>
            {campagnes.length > 0 && (
              <>
                <Tuiles
                  chiffres={[
                    { label: 'Budget du bon de commande', valeur: da(b.budget), note: b.etat === 'termine' ? 'Terminé' : 'En cours' },
                    { label: 'Réparti sur les campagnes', valeur: da(reparti), note: `${campagnes.length} campagne${campagnes.length > 1 ? 's' : ''}` },
                    { label: 'Reste à répartir', valeur: da(Math.max(0, b.budget - reparti)), note: plan ? 'Le total ne dépasse jamais le budget' : `${auteur} le répartit` },
                  ]}
                />
                <TableCampagnesClient campagnes={campagnes} jour={jour} />
                {(!plan || plan.etat === 'accepte') && (
                  <div>
                    <Link href={page} className={classeBouton()}>
                      Voir le plan
                    </Link>
                  </div>
                )}
              </>
            )}
            {campagnes.length === 0 && plan && plan.etat !== 'accepte' && (
              <div className="ligne entre">
                <p className="sous">
                  {plan.etat === 'envoye'
                    ? `Envoyé pour validation : ${auteur} le vérifie.`
                    : plan.etat === 'refuse'
                      ? `Refusé par ${auteur}. Motif : ${plan.motif}${plan.detail ? `. ${plan.detail}` : ''}.`
                      : `Brouillon, ${plan.campagnes.length} campagne${plan.campagnes.length > 1 ? 's' : ''}.`}
                </p>
                <Link href={page} className={classeBouton(plan.etat === 'envoye' ? 'secondaire' : 'principal')}>
                  {plan.etat === 'envoye' ? 'Voir le plan envoyé' : plan.etat === 'refuse' ? 'Corriger le plan' : 'Continuer le brouillon'}
                </Link>
              </div>
            )}
            {campagnes.length === 0 && !plan && (
              <div className="ligne entre">
                <p className="sous">{peutCreer ? 'Aucune campagne sur ce bon de commande pour l’instant.' : b.etat === 'termine' ? 'Aucune campagne sur ce bon de commande.' : `Aucune campagne pour l’instant : ${auteur} prépare le plan.`}</p>
                {peutCreer && (
                  <Link href={page} className={classeBouton('principal')}>
                    <Icone nom="plus" />
                    Créer le plan média
                  </Link>
                )}
              </div>
            )}
          </section>
        )
      })}
      <Remarque>Pour changer une campagne, la mettre en pause ou l’arrêter, ouvrez son plan puis « Demander une modification » : c’est votre agence qui décide.</Remarque>
    </>
  )
}
