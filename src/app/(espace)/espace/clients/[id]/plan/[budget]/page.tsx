import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Copier } from '@/components/Copier'
import { EditeurPlanAgence } from '@/components/EditeurPlanAgence'
import { TableAdsetsClient, TableCampagnesClient } from '@/components/espace'
import { Pastille } from '@/components/pastilles'
import { Remarque } from '@/components/plan'
import { Entete, Icone, Tuiles, classeBouton } from '@/components/ui'
import { HistoriquePlan, lignesHistorique } from '@/components/HistoriquePlan'
import { CREATIFS, lienFinal, trouverObjectif, utmAd } from '@/lib/ads'
import { aujourdhui, dateFr, jourDe } from '@/lib/calculs'
import { etiquette, libelleChangement, valeurLue } from '@/lib/demandes-plan'
import { lireAdsClientAgence, lireClientAgence, lireHistoriqueAgence, lireMonEspace, lirePlanBC, lirePlansAgence, nomBudgetClient } from '@/lib/espace-client'
import { da } from '@/lib/format'
import { audiencesClientAgence } from '@/lib/donnees-audiences'
import { lienSur, sansUtm } from '@/lib/plan-agence'

export const metadata: Metadata = { title: 'Plan média' }

const court = (url: string) => url.replace(/^https?:\/\//, '')

// L'espace d'une agence : le plan média d'un bon de commande de son client.
// Tant qu'il n'est pas accepté, elle le crée, l'enregistre en brouillon et l'envoie (écrans 19 et 19 bis).
// Une fois accepté, elle le lit : campagnes, état, objectif calculé, résultat, et leurs liens ou leurs ad sets et ads (écrans 20 et 20 ter).
export default async function PlanDuBonDeCommande({ params, searchParams }: { params: Promise<{ id: string; budget: string }>; searchParams: Promise<{ depuis?: string | string[] }> }) {
  const { id, budget } = await params
  const { depuis } = await searchParams
  const [espace, fiche, ctx] = await Promise.all([lireMonEspace(), lireClientAgence(id), lirePlanBC(budget)])
  if (!espace || espace.client.type !== 'agence' || !fiche || !ctx || ctx.client.id !== id) notFound()
  const agence = espace.agence?.nom || 'Votre agence'
  const plan = ctx.plan
  const bcNom = nomBudgetClient({ ...ctx.bc, facture_numero: null })

  // Un plan à lire : le sien une fois accepté (écrans 20 et 20 ter), ou celui que mon agence a fait pour elle (écran 20 bis).
  if (plan?.etat === 'accepte' || (!plan && ctx.campagnes > 0)) {
    const [ads, historique] = await Promise.all([lireAdsClientAgence(id), lireHistoriqueAgence(budget)])
    const campagnes = ads.campagnes.filter((c) => c.budget_id === budget)
    const reparti = campagnes.reduce((s, c) => s + c.budget_da, 0)
    const sien = plan?.etat === 'accepte'
    const tout = plan?.niveau === 'tout'
    const enAttente = historique.demandes.find((d) => d.etat === 'envoyee')
    const nom = (cid: string) => {
      const c = campagnes.find((x) => x.id === cid)
      return c ? etiquette(c, campagnes) : 'une campagne'
    }
    const lignes = lignesHistorique(historique.lignes, historique.demandes, campagnes)
    if (plan && plan.envoye_le) lignes.push({ id: 'envoi', qui: 'agence', quoi: 'Plan créé et envoyé', avant: null, apres: `${plan.campagnes.length} campagne${plan.campagnes.length > 1 ? 's' : ''}, ${da(plan.campagnes.reduce((s, c) => s + c.budget, 0))}`, note: '', le: plan.envoye_le })
    const moi = espace.client.contact ? `${espace.client.contact}, ${espace.client.nom}` : espace.client.nom
    return (
      <>
        <Entete
          retour={{ href: `/espace/clients/${id}/plan`, label: 'Plan média' }}
          titre="Plan média"
          etiquette={
            sien ? (
              <Pastille genre="ok" icone="coche">
                Accepté
              </Pastille>
            ) : (
              <Pastille genre="neutre" icone="coche">
                Fait par {agence}
              </Pastille>
            )
          }
          sous={
            sien
              ? `${ctx.client.nom}, bon de commande ${bcNom}.${plan?.repondu_le ? ` Accepté le ${dateFr(jourDe(plan.repondu_le))}.` : ''}`
              : `Le plan média de ${ctx.client.nom}, bon de commande ${bcNom}. Il a été préparé par ${agence} : vous n’avez rien à valider.`
          }
          actions={
            <>
              {sien && (
                <Link href={`/espace/clients/${id}/plan/${budget}/dupliquer`} className={classeBouton()}>
                  Dupliquer ce plan
                </Link>
              )}
              {ctx.bc.etat === 'ouvert' && !enAttente && campagnes.some((c) => c.etat !== 'terminee') && (
                <Link href={`/espace/clients/${id}/plan/${budget}/modifier`} className={classeBouton('principal')}>
                  <Icone nom="crayon" />
                  Demander une modification
                </Link>
              )}
            </>
          }
        />
        {enAttente && (
          <section className="pile">
            <div className="ligne entre">
              <h2>Votre demande en attente</h2>
              <Pastille genre="attention" icone="horloge">
                En attente de réponse
              </Pastille>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>
              {enAttente.changements.map((c, i) => (
                <li key={i}>
                  {libelleChangement(c.quoi, nom(c.campagne_id)).replace(/^./, (x) => x.toUpperCase())}
                  {c.quoi === 'pause' || c.quoi === 'arret' ? '' : ` : de ${valeurLue(c.avant)} à ${valeurLue(c.apres)}`}
                </li>
              ))}
            </ul>
            {enAttente.justificatif && <p className="sous">Justificatif : {enAttente.justificatif}</p>}
            <p className="sous">Envoyée le {dateFr(jourDe(enAttente.le))}. Rien ne change avant la réponse.</p>
          </section>
        )}
        <Tuiles
          chiffres={[
            { label: 'Budget du bon de commande', valeur: da(ctx.bc.budget), note: bcNom },
            { label: 'Réparti', valeur: da(reparti), note: `Sur ${campagnes.length} campagne${campagnes.length > 1 ? 's' : ''}` },
            { label: 'Reste à répartir', valeur: da(Math.max(0, ctx.bc.budget - reparti)), note: 'Le total ne dépasse jamais le budget' },
          ]}
        />
        <section className="pile">
          <h2>Campagnes du plan</h2>
          {campagnes.length === 0 ? <p className="sous">Aucune campagne sur ce bon de commande.</p> : <TableCampagnesClient campagnes={campagnes} jour={aujourdhui()} avecBudget />}
        </section>
        {!sien ? (
          campagnes.some((c) => c.adsets) && (
            <section className="pile">
              <h2>Ad sets et ads</h2>
              <TableAdsetsClient campagnes={campagnes} />
            </section>
          )
        ) : tout ? (
          campagnes.some((c) => c.adsets) && (
            <section className="pile">
              <h2>Ad sets et ads</h2>
              <TableAdsetsClient campagnes={campagnes} utm />
            </section>
          )
        ) : (
          <section className="pile">
            <h2>Liens et créatifs</h2>
            <div className="tableau bloc">
              <table style={{ minWidth: 900 }}>
                <thead>
                  <tr>
                    <th scope="col">Campagne</th>
                    <th scope="col">Lien de destination</th>
                    <th scope="col">UTM</th>
                    <th scope="col">Créatif dans Drive</th>
                  </tr>
                </thead>
                <tbody>
                  {campagnes.map((c) => {
                    const l = ctx.liens.find((x) => x.campagne_id === c.id)
                    const lien = lienSur(l?.lien_url)
                    const drive = lienSur(l?.drive_url)
                    const u = utmAd(c.plateforme, c.nom, 1, 1)
                    return (
                      <tr key={c.id}>
                        <td className="fort">{trouverObjectif(c.objectif) ? c.objectif.split(' · ')[0] : c.objectif}</td>
                        <td>
                          {lien ? (
                            <a href={lien} target="_blank" rel="noopener noreferrer" className="lien" style={{ overflowWrap: 'anywhere' }}>
                              {court(lien)}
                            </a>
                          ) : (
                            <span className="sous">Pas de lien</span>
                          )}
                        </td>
                        <td>
                          {lien && l?.lien_type === 'site' ? (
                            <div className="deux-lignes" style={{ alignItems: 'flex-start' }}>
                              <span className="fort">
                                {u.source}, {u.medium}
                              </span>
                              <span className="petit" style={{ overflowWrap: 'anywhere' }}>
                                {u.campaign}
                              </span>
                              <Copier texte={lienFinal(lien, u)} label="Copier le lien final" />
                            </div>
                          ) : (
                            <span className="sous">{sansUtm(lien ?? '')}</span>
                          )}
                        </td>
                        <td>
                          <div className="deux-lignes" style={{ alignItems: 'flex-start', gap: 5 }}>
                            {drive ? (
                              <a href={drive} target="_blank" rel="noopener noreferrer" className="lien fort">
                                Ouvrir dans Drive
                              </a>
                            ) : (
                              <span className="sous">Pas encore de dossier</span>
                            )}
                            {l && (
                              <Pastille genre={l.creatif === 'valide' ? 'ok' : l.creatif === 'recu' ? 'attention' : 'discret'} icone={l.creatif === 'valide' ? 'coche' : l.creatif === 'recu' ? 'horloge' : 'crayon'}>
                                {CREATIFS.find(([k]) => k === l.creatif)?.[1] ?? ''}
                              </Pastille>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <section className="pile">
          <h2>Historique</h2>
          <HistoriquePlan lignes={lignes} qui={{ ahmad: agence, agence: moi }} />
        </section>
        <Remarque>Les modifications faites par {agence} s’appliquent tout de suite : vous les voyez ici, avec l’ancienne et la nouvelle valeur.</Remarque>
      </>
    )
  }

  // Créer le plan : quand je la laisse faire, sur un bon de commande ouvert qui n'a pas encore de campagne.
  const peutCreer = (ctx.niveau === 'campagnes' || ctx.niveau === 'tout') && ctx.bc.etat === 'ouvert' && ctx.campagnes === 0
  if (!plan && !peutCreer) redirect(`/espace/clients/${id}/plan`)
  // Envoyé, le plan se lit comme il a été fait. Sinon, il suit mon réglage d'aujourd'hui.
  const niveau = plan?.etat === 'envoye' ? plan.niveau : ctx.niveau === 'tout' ? 'tout' : 'campagnes'

  // Reprendre un plan existant : ses campagnes remplacent celles de l'écran, sans les dates. Rien n'est gardé avant « Enregistrer le brouillon ».
  let depart = plan?.campagnes ?? []
  let copie: string | null = null
  if (typeof depuis === 'string' && (!plan || plan.etat === 'brouillon' || plan.etat === 'refuse')) {
    const source = (await lirePlansAgence()).find((p) => p.id === depuis)
    if (source) {
      depart = source.campagnes.map((c) => ({ ...c, debut: '', fin: '' }))
      copie = `${source.client}, ${source.bc ?? 'bon de commande'}`
    }
  }
  depart = depart.map((c) => ({ ...c, plateforme: ctx.client.plateformes.includes(c.plateforme) ? c.plateforme : '' }))
  // Les audiences et les ciblages que j'ai rattachés à ce client : rien d'autre du compte pub n'est montré à l'agence.
  const duClient = niveau === 'tout' && ctx.client.plateformes.includes('Meta') ? await audiencesClientAgence(id) : { audiences: [], ciblages: [] }

  return (
    <EditeurPlanAgence
      client={{ id, nom: ctx.client.nom }}
      bc={{ id: budget, nom: bcNom, budget: ctx.bc.budget, accepte_le: ctx.bc.repondu_le ? jourDe(ctx.bc.repondu_le) : null }}
      niveau={niveau}
      plateformes={ctx.client.plateformes}
      limites={ctx.limites}
      jour={plan?.cree_le ?? aujourdhui()}
      etat={plan?.etat ?? null}
      envoyeLe={plan?.envoye_le ? jourDe(plan.envoye_le) : null}
      refus={plan?.etat === 'refuse' ? { motif: plan.motif, detail: plan.detail, le: plan.repondu_le ? jourDe(plan.repondu_le) : null } : null}
      depart={depart}
      copie={copie}
      agence={agence}
      audiences={duClient.audiences}
      ciblages={duClient.ciblages}
    />
  )
}
