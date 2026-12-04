import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PastilleBudgetClient, TableCampagnesClient } from '@/components/espace'
import { Remarque } from '@/components/plan'
import { Entete } from '@/components/ui'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { lireMesAds, nomBudgetClient } from '@/lib/espace-client'
import { da, taux } from '@/lib/format'

export const metadata: Metadata = { title: 'Bon de commande' }

// Un bon de commande vu par le client : son budget, puis les campagnes qui s'y lient après l'accord de l'agence.
export default async function BonDeCommande({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ads = await lireMesAds()
  const budget = ads.budgets.find((b) => b.id === id)
  if (!budget) notFound()
  const jour = aujourdhui()
  const campagnes = ads.campagnes.filter((c) => c.budget_id === budget.id)
  const ouvert = budget.etat === 'ouvert' || budget.etat === 'termine'
  const commission = budget.commission_pct === null ? null : Math.round((budget.budget * budget.commission_pct) / 100)
  const bc = budget.genre === 'bc'
  return (
    <>
      <Entete
        retour={{ href: '/espace/devis', label: 'Devis et bons de commande' }}
        titre={bc ? `Bon de commande ${nomBudgetClient(budget)}` : `Budget payé, ${nomBudgetClient(budget)}`}
        etiquette={<PastilleBudgetClient budget={budget} />}
        sous={
          budget.cree_par_client
            ? `Créé par vous le ${dateFr(budget.date)}.${budget.etat === 'attente' ? ' Votre agence doit l’accepter.' : ''}`
            : `Du ${dateFr(budget.date)}.`
        }
      />
      <section className="pile">
        <h2>Budget</h2>
        <dl className="coordonnees">
          <div>
            <dt>Budget publicitaire</dt>
            <dd>{da(budget.budget)}</dd>
          </div>
          {ouvert && commission !== null && (
            <>
              <div>
                <dt>Commission {taux(budget.commission_pct ?? 0)}&nbsp;%</dt>
                <dd>{da(commission)}</dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>{da(budget.budget + commission)}</dd>
              </div>
              <div>
                <dt>Budget consommé</dt>
                <dd>{da(budget.consomme)}</dd>
              </div>
            </>
          )}
        </dl>
        {budget.etat === 'attente' && <Remarque>Votre budget s’ouvre dès l’accord de votre agence. La commission et le total s’affichent alors ici.</Remarque>}
        {budget.etat === 'refuse' && (
          <p className="remarque attention" style={{ fontWeight: 600 }}>
            Votre agence n’a pas accepté ce bon de commande{budget.repondu_le ? ` le ${dateFr(budget.repondu_le)}` : ''}. Motif : {budget.refus_motif || 'non précisé'}
          </p>
        )}
        {bc && budget.etat !== 'refuse' && <Remarque>La facture vous est envoyée quand le budget est consommé.</Remarque>}
      </section>
      <section className="pile">
        <h2>Campagnes liées</h2>
        {campagnes.length === 0 ? <p className="sous">Aucune campagne pour l’instant.</p> : <TableCampagnesClient campagnes={campagnes} jour={jour} />}
        {budget.etat !== 'refuse' && budget.etat !== 'termine' && (
          <Remarque>
            {bc
              ? 'Les campagnes se lient à ce bon de commande après l’accord de votre agence, une par une. Chacune a son objectif.'
              : 'Les campagnes se lient à ce budget une par une. Chacune a son objectif.'}
          </Remarque>
        )}
      </section>
    </>
  )
}
