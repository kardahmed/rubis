import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Pastille } from '@/components/pastilles'
import { Ecart, EtatEtActions, NomCampagne, Remarque, compteDe, coutDe, resultatsDe, structure } from '@/components/plan'
import { terminerBudget } from '@/app/(app)/ads/actions'
import { Entete, Icone, LienBouton, Tuiles, classeBouton, type Chiffre } from '@/components/ui'
import { avancement, nomTrimestre, trimestreDe } from '@/lib/ads'
import { ETATS_BUDGET, calculerBudget, nomBudget } from '@/lib/budgets'
import { aujourdhui, dateFr, jourDe } from '@/lib/calculs'
import { listerComptesMetaRelies } from '@/lib/donnees-meta'
import { lireBudget, lireClient, lirePlanDuBudget, listerCampagnes, listerComptesPub } from '@/lib/donnees'
import { da, nombre, taux, usd } from '@/lib/format'

export const metadata: Metadata = { title: 'Plan média' }

// Mon plan média : les campagnes liées à un budget (bon de commande ou budget payé d'avance).
// Elles s'ajoutent après sa création, une par une. Rien de cette page n'est montré au client.
export default async function PlanMedia({ params }: { params: Promise<{ id: string; budget: string }> }) {
  const { id, budget: budgetId } = await params
  const [client, budget, campagnes, comptes, planAgence, comptesMeta] = await Promise.all([lireClient(id), lireBudget(budgetId), listerCampagnes(budgetId), listerComptesPub(), lirePlanDuBudget(budgetId), listerComptesMetaRelies()])
  // Le vrai compte chez Meta de chaque compte pub de Rubis, quand il est relié et lu.
  const metaDe = (compteId: string) => comptesMeta.find((m) => m.compte_pub_id === compteId)
  if (!client || !budget || budget.client_id !== client.id) notFound()
  // Un bon de commande créé par le client n'a pas de plan tant que je ne l'ai pas accepté.
  if (budget.etat === 'attente' || budget.etat === 'refuse') notFound()
  const avance = budget.genre === 'avance'
  const calcul = calculerBudget({ budget: budget.budget, commission_pct: budget.commission_pct, part_pct: budget.part_pct, taux: budget.taux, transaction_pct: budget.transaction_pct })
  const reparti = Math.round(campagnes.reduce((s, c) => s + c.budget_usd, 0) * 100) / 100
  const reste = Math.round((calcul.dollars - reparti) * 100) / 100
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
  const ouvert = budget.etat === 'ouvert'
  // Un budget se termine quand toutes ses campagnes sont arrêtées.
  const terminable = ouvert && campagnes.length > 0 && campagnes.every((c) => c.etat === 'terminee')

  const chiffres: Chiffre[] = [
    { label: avance ? 'Budget payé d’avance' : 'Budget du bon de commande', valeur: da(budget.budget), note: `Commission ${taux(budget.commission_pct)} % en plus` },
    { label: 'Vrai budget pub', valeur: usd(calcul.dollars), note: `${da(calcul.vrai)}, au taux de ${taux(calcul.toutCompris)} DA` },
    { label: 'Reste à répartir', valeur: usd(reste), note: campagnes.length ? `${usd(reparti)} déjà répartis sur ${pluriel(campagnes.length, 'campagne')}` : 'Aucune campagne pour l’instant' },
  ]

  return (
    <>
      <Entete
        retour={{ href: `/clients/${client.id}`, label: client.nom }}
        titre="Plan média"
        etiquette={
          !ouvert ? (
            <Pastille genre="discret" icone={budget.etat === 'termine' ? 'coche' : 'horloge'}>
              {ETATS_BUDGET[budget.etat]}
            </Pastille>
          ) : avance ? (
            <Pastille genre="neutre" icone="coche">
              Payé d’avance
            </Pastille>
          ) : undefined
        }
        sous={`${nomBudget(budget)}, ${client.nom}. Coûts du ${nomTrimestre(trimestreDe(aujourdhui()))}.`}
        actions={
          <>
            {ouvert && (
              <LienBouton href={`/plan/campagne?budget=${budget.id}`} genre="principal" icone="plus">
                Ajouter une campagne
              </LienBouton>
            )}
            {budget.etat === 'termine' && (
              <LienBouton href={`/clients/${client.id}/budgets/${budget.id}/bilan`} genre="principal">
                Bilan
              </LienBouton>
            )}
            {terminable && (
              <form action={terminerBudget}>
                <input type="hidden" name="id" value={budget.id} />
                <button type="submit" className={classeBouton()}>
                  <span>Terminer ce {avance ? 'budget' : 'bon de commande'}</span>
                </button>
              </form>
            )}
            <LienBouton href={`/clients/${client.id}/budgets/${budget.id}/rentabilite`}>Rentabilité</LienBouton>
            {client.agence_id && <LienBouton href={`/clients/${client.id}/budgets/${budget.id}/historique`}>Historique</LienBouton>}
            {campagnes.length > 0 && (
              <LienBouton href={`/plan/dupliquer?budget=${budget.id}`} icone="copier">
                Dupliquer ce plan
              </LienBouton>
            )}
          </>
        }
      />
      {planAgence && planAgence.etat === 'envoye' && campagnes.length === 0 && (
        <div className="ligne entre bloc" style={{ padding: '14px 18px' }}>
          <p className="sous">L’agence a envoyé son plan média pour ce bon de commande{planAgence.envoye_le ? ` le ${dateFr(jourDe(planAgence.envoye_le))}` : ''} : il attend ta vérification.</p>
          <LienBouton href={`/a-valider/plan/${planAgence.id}`} genre="principal">
            Vérifier le plan
          </LienBouton>
        </div>
      )}
      {planAgence && (planAgence.etat === 'brouillon' || planAgence.etat === 'refuse') && campagnes.length === 0 && (
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>{planAgence.etat === 'refuse' ? 'Tu as refusé le plan de l’agence : elle le corrige, puis elle le renvoie.' : 'L’agence prépare le plan média de ce bon de commande.'}</span>
        </p>
      )}
      <Tuiles chiffres={chiffres} />
      <section className="pile">
        <div className="ligne entre">
          <h2>Campagnes liées à ce {avance ? 'budget' : 'bon de commande'}</h2>
          {campagnes.length > 0 && <LienBouton href={`/clients/${client.id}/budgets/${budget.id}/detail`}>Voir les ad sets et les ads</LienBouton>}
        </div>
        {campagnes.length === 0 ? (
          <p className="sous">Aucune campagne pour l’instant. Tu les lies une par une, avec « Ajouter une campagne ».</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 1180 }}>
              <thead>
                <tr>
                  <th scope="col">Campagne</th>
                  <th scope="col">État</th>
                  <th scope="col">Date de début</th>
                  <th scope="col">Date de fin</th>
                  <th scope="col">Compte pub</th>
                  <th scope="col" className="num">
                    Budget pub
                  </th>
                  <th scope="col" className="num">
                    Coût de la période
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
                </tr>
              </thead>
              <tbody>
                {campagnes.map((c) => {
                  const compte = compteDe(comptes, c.compte_id)
                  const suivi = avancement(c)
                  return (
                    <tr key={c.id}>
                      <td>
                        <div className="deux-lignes">
                          <Link href={`/plan/campagne?id=${c.id}`} style={{ color: 'inherit' }}>
                            <NomCampagne nom={c.nom} />
                          </Link>
                          <span className="petit">{[c.plateforme, c.objectif, c.zone].filter(Boolean).join(', ')}</span>
                          <Link href={`/clients/${client.id}/budgets/${budget.id}/detail`} className="petit lien">
                            {structure(c)}
                          </Link>
                          {c.plateforme === 'Meta' &&
                            (c.meta_campagne_id ? (
                              <Link href={c.meta_publiee_le ? `/campagnes/meta/${c.meta_campagne_id}` : `/campagnes/envoyer/${c.id}`} className="petit lien" style={c.meta_publiee_le ? undefined : { fontWeight: 600 }}>
                                {c.meta_publiee_le ? 'Sur Meta' : 'Publier sur Meta'}
                              </Link>
                            ) : (
                              <Link href={`/campagnes/envoyer/${c.id}`} className="petit lien" style={{ fontWeight: 600 }}>
                                Envoyer à Meta
                              </Link>
                            ))}
                        </div>
                      </td>
                      <td>
                        <EtatEtActions campagne={c} />
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{c.debut ? dateFr(c.debut) : <span className="sous">À fixer</span>}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{c.fin ? dateFr(c.fin) : <span className="sous">À fixer</span>}</td>
                      <td>
                        <div className="deux-lignes">
                          <Link href={`/plan/compte?id=${c.id}`} className="fort" style={{ color: 'inherit' }}>
                            {metaDe(c.compte_id)?.nom ?? compte?.nom ?? '—'}
                          </Link>
                          <span className="petit">{metaDe(c.compte_id) ? `act_${metaDe(c.compte_id)?.id} · ${metaDe(c.compte_id)?.devise}` : compte?.devise}</span>
                        </div>
                      </td>
                      <td className="num" style={{ fontWeight: 700 }}>
                        {usd(c.budget_usd)}
                      </td>
                      <td className="num">{coutDe(c)}</td>
                      <td className="num">
                        <div className="deux-lignes">
                          <span className="fort">{nombre(c.objectif_calcule)}</span>
                          <span className="petit">{resultatsDe(c)}</span>
                        </div>
                      </td>
                      <td className="num">
                        {c.etat === 'alancer' ? (
                          <span className="sous">—</span>
                        ) : (
                          <div className="deux-lignes">
                            <span className="fort">{nombre(suivi.resultat)}</span>
                            <span className="petit">{usd(suivi.depense)} dépensés</span>
                          </div>
                        )}
                      </td>
                      <td className="num">{c.etat === 'alancer' ? <span className="sous">—</span> : <Ecart resultat={suivi.resultat} objectif={c.objectif_calcule} retard={suivi.retard} />}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <Remarque>
        Tu lies les campagnes après la création du {avance ? 'budget' : 'bon de commande'}, une par une. L’objectif et les dates se fixent ici, campagne par campagne.
      </Remarque>
      <Remarque>Chaque campagne a son mode de budget. CBO : le budget est sur la campagne. ABO : il est sur chaque ad set, et la campagne fait le total.</Remarque>
      <Remarque>
        Le nom d’une campagne se compose tout seul : client, numéro {avance ? 'de la facture d’avance' : 'du bon de commande'}, date, plateforme, objectif et numéro d’ordre. Les UTM se
        remplissent à partir de ce nom.
      </Remarque>
      <Remarque>Le coût de la période vient de tes réglages, par compte et par objectif. Change le compte d’une campagne : son objectif calculé se recalcule.</Remarque>
      <Remarque>Le total des campagnes ne dépasse jamais le vrai budget pub de ce {avance ? 'budget' : 'bon de commande'}.</Remarque>
      <Remarque>
        Une campagne ne se lance pas sans créatif validé. Une fois lancée, ses dates ne changent plus : pour d’autres dates, tu l’arrêtes et tu la relances depuis « Actions ».
      </Remarque>
      <Remarque>Le résultat et le dépensé viennent de l’import des résultats. En rouge : le résultat avance moins vite que le budget.</Remarque>
    </>
  )
}
