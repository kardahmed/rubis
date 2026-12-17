import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { terminerBudget } from '@/app/(app)/ads/actions'
import { Pastille } from '@/components/pastilles'
import { Ecart, NomCampagne, Remarque, resultatsDe } from '@/components/plan'
import { Entete, LienBouton, Tuiles, classeBouton, type Chiffre } from '@/components/ui'
import { avancement } from '@/lib/ads'
import { ETATS_BUDGET, calculDe, consomme, direNumeros, nomBudget, partDe } from '@/lib/budgets'
import { dateFr } from '@/lib/calculs'
import { lireBudget, lireClient, lireFactureBreve, lireFacturesDuBudget, listerCampagnes } from '@/lib/donnees'
import { lireQuiRepond } from '@/lib/donnees-qui-repond'
import { QuiRepond } from '@/components/QuiRepond'
import { da, nombre, taux } from '@/lib/format'

export const metadata: Metadata = { title: 'Bilan' }

// Bilan d'un budget (bon de commande ou budget payé d'avance) : ce qui a été consommé au prix convenu,
// puis pour chaque campagne l'objectif, le résultat et l'écart. C'est la matière du rapport client :
// ni compte pub, ni coût, ni marge.
export default async function Bilan({ params }: { params: Promise<{ id: string; budget: string }> }) {
  const { id, budget: budgetId } = await params
  const [client, budget, campagnes] = await Promise.all([lireClient(id), lireBudget(budgetId), listerCampagnes(budgetId)])
  if (!client || !budget || budget.client_id !== client.id) notFound()
  // Un bon de commande créé par le client n'a pas de plan tant que je ne l'ai pas accepté.
  if (budget.etat === 'attente' || budget.etat === 'refuse') notFound()
  const avance = budget.genre === 'avance'
  const termine = budget.etat === 'termine'
  const facture = await lireFactureBreve(avance ? budget.facture_id : budget.facture_fin_id)
  // Payé d'avance par un devis en plusieurs factures : elles comptent ensemble.
  const payees = avance ? await lireFacturesDuBudget(budget.facture_id) : []
  // « Qui répond le mieux » (ligne 9) : ce que le rapport client dit en plus, en parts des résultats.
  const quiRepond = await lireQuiRepond(budget.id)
  const { dollars } = calculDe(budget)
  const lignes = campagnes.filter((c) => c.etat !== 'alancer').map((c) => ({ ...c, suivi: avancement(c) }))
  const utilise = consomme(budget.budget, dollars, lignes.reduce((s, l) => s + l.suivi.depense, 0))
  const commission = Math.round((utilise * budget.commission_pct) / 100)
  // Une campagne hors plan n'a pas d'objectif : elle ne compte ni pour ni contre.
  const visees = lignes.filter((l) => l.objectif_calcule > 0)
  const atteints = visees.filter((l) => l.suivi.depasse).length
  const ce = avance ? 'budget' : 'bon de commande'

  const chiffres: Chiffre[] = [
    { label: 'Budget consommé', valeur: da(utilise), note: `${partDe(utilise, budget.budget) || '0\u00A0%'} du ${ce}` },
    {
      label: 'Objectifs atteints',
      valeur: visees.length ? `${atteints} sur ${visees.length}` : '—',
      note: lignes.length === 0 ? 'Aucune campagne lancée' : visees.length === 0 ? 'Aucune campagne avec un objectif' : atteints === visees.length ? 'Tous sont atteints' : `${visees.length - atteints} en dessous de l’objectif`,
    },
    payees.length > 1
      ? {
          label: `Factures ${direNumeros(payees.map((f) => f.numero))}`,
          valeur: 'Payées',
          note: `${da(payees.reduce((t, f) => t + f.total, 0))} en tout`,
          ton: 'vert',
        }
      : facture
      ? {
          label: `Facture ${facture.numero}`,
          valeur: facture.reste <= 0 ? 'Payée' : facture.paye > 0 ? 'Payée en partie' : 'À payer',
          note: `${da(facture.total)}, le ${dateFr(facture.date)}`,
          ton: facture.reste <= 0 ? 'vert' : undefined,
        }
      : { label: 'Facture', valeur: termine ? 'À relier' : 'À la fin', note: `À facturer : ${da(utilise + commission)}, commission ${taux(budget.commission_pct)}\u00A0% comprise` },
  ]
  // Ce que dira le rapport client pour cette campagne.
  const phrase = (l: (typeof lignes)[number]) => {
    if (l.objectif_calcule <= 0) return '—'
    const part = Math.round((l.suivi.resultat / l.objectif_calcule) * 100)
    return part > 100 ? `Objectif dépassé de +${part - 100}\u00A0%` : part === 100 ? 'Objectif atteint' : `${part}\u00A0% de l’objectif`
  }

  return (
    <>
      <Entete
        retour={{ href: `/clients/${client.id}/budgets/${budget.id}`, label: 'Plan média' }}
        titre={`Bilan de ${nomBudget(budget)}`}
        etiquette={
          <Pastille genre={termine ? (avance || facture ? 'ok' : 'attention') : 'discret'} icone={termine && (avance || facture) ? 'coche' : 'horloge'}>
            {termine ? (avance ? 'Terminé' : facture ? 'Terminé et facturé' : 'Terminé, à facturer') : ETATS_BUDGET[budget.etat]}
          </Pastille>
        }
        sous={`${client.nom}, du ${dateFr(budget.date)}${budget.termine_le ? `, terminé le ${dateFr(budget.termine_le)}` : ''}.`}
        actions={
          termine && !avance ? (
            <>
              <LienBouton href={`/plan/facture?budget=${budget.id}`} genre={facture ? undefined : 'principal'}>
                {facture ? 'Changer la facture' : 'Relier la facture'}
              </LienBouton>
              {!facture && (
                <form action={terminerBudget}>
                  <input type="hidden" name="id" value={budget.id} />
                  <button type="submit" name="action" value="rouvrir" className={classeBouton()}>
                    Rouvrir
                  </button>
                </form>
              )}
            </>
          ) : termine ? (
            <form action={terminerBudget}>
              <input type="hidden" name="id" value={budget.id} />
              <button type="submit" name="action" value="rouvrir" className={classeBouton()}>
                Rouvrir
              </button>
            </form>
          ) : undefined
        }
      />
      <Tuiles chiffres={chiffres} />
      <section className="pile">
        <h2>Objectif, résultat, écart</h2>
        {lignes.length === 0 ? (
          <p className="sous">Aucune campagne lancée sur ce {ce}.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 980 }}>
              <thead>
                <tr>
                  <th scope="col">Campagne</th>
                  <th scope="col" className="num">
                    Budget consommé
                  </th>
                  <th scope="col" className="num">
                    Objectif calculé
                  </th>
                  <th scope="col" className="num">
                    Résultat
                  </th>
                  <th scope="col" className="num">
                    Écart
                  </th>
                  <th scope="col">Dans le rapport client</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div className="deux-lignes">
                        <NomCampagne nom={l.nom} />
                        <span className="petit">{[l.nom_plateforme, l.plateforme, l.objectif, l.zone].filter(Boolean).join(', ')}</span>
                      </div>
                    </td>
                    <td className="num">{da(consomme(budget.budget, dollars, l.suivi.depense))}</td>
                    <td className="num">
                      {l.objectif_calcule > 0 ? (
                        <div className="deux-lignes">
                          <span>{nombre(l.objectif_calcule)}</span>
                          <span className="petit">{resultatsDe(l)}</span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="num">
                      <div className="deux-lignes">
                        <span className="fort">{nombre(l.suivi.resultat)}</span>
                        <span className="petit">{resultatsDe(l)}</span>
                      </div>
                    </td>
                    <td className="num">
                      <Ecart resultat={l.suivi.resultat} objectif={l.objectif_calcule} retard={l.suivi.retard} />
                    </td>
                    <td>{phrase(l)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {quiRepond && <QuiRepond q={quiRepond} sous={avance ? `Budget ${nomBudget(budget)}` : `Bon de commande ${nomBudget(budget).replace(/^BC\s*/i, '')}`} pourMoi />}
      <section className="pile">
        <h2>Ce que contient le rapport client</h2>
        <Remarque>Le budget consommé, au prix convenu.</Remarque>
        <Remarque>Pour chaque campagne : l’objectif, le résultat et l’écart.</Remarque>
        <Remarque>Jamais tes comptes pub, tes coûts ni ta marge.</Remarque>
      </section>
      <Remarque>Un objectif dépassé n’est jamais facturé en plus.</Remarque>
    </>
  )
}
