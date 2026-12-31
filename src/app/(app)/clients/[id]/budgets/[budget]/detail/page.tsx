import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Copier } from '@/components/Copier'
import { Pastille } from '@/components/pastilles'
import { NomCampagne, PastilleCampagne, Remarque, compteDe, coutDe, resultatsDe, structure } from '@/components/plan'
import { Entete, LienBouton } from '@/components/ui'
import { CREATIFS, LIENS, avancement, ecrirePrix, lienFinal, limiteDe, utmAd } from '@/lib/ads'
import { nomBudget } from '@/lib/budgets'
import { dateFr } from '@/lib/calculs'
import { lireBudget, lireClient, lireProfil, listerCampagnes, listerComptesPub } from '@/lib/donnees'
import { nombre, usd } from '@/lib/format'
import type { Ad } from '@/lib/types'

export const metadata: Metadata = { title: 'Plan média, en détail' }

const court = (url: string) => url.replace(/^https?:\/\//, '')
const nom = (liste: [string, string][], code: string) => liste.find(([c]) => c === code)?.[1] ?? ''

function Creatif({ ad }: { ad: Ad }) {
  return (
    <div className="deux-lignes" style={{ alignItems: 'flex-start', gap: 5 }}>
      {ad.meta_media ? (
        <>
          <span className="fort">{ad.meta_media.genre === 'publication' ? 'Publication Facebook' : ad.meta_media.genre === 'instagram' ? 'Publication Instagram' : ad.meta_media.genre === 'video' ? 'Vidéo du compte pub' : 'Image du compte pub'}</span>
          <span className="petit" style={{ overflowWrap: 'anywhere' }}>
            {ad.meta_media.nom}
          </span>
        </>
      ) : ad.drive_url ? (
        <>
          <a href={ad.drive_url} target="_blank" rel="noreferrer" className="lien fort">
            Ouvrir dans Drive
          </a>
          <span className="petit" style={{ overflowWrap: 'anywhere' }}>
            {court(ad.drive_url)}
          </span>
        </>
      ) : (
        <span className="sous">Pas encore de dossier</span>
      )}
      <Pastille genre={ad.creatif === 'valide' ? 'ok' : ad.creatif === 'recu' ? 'attention' : 'discret'} icone={ad.creatif === 'valide' ? 'coche' : ad.creatif === 'recu' ? 'horloge' : 'crayon'}>
        {nom(CREATIFS, ad.creatif)}
      </Pastille>
    </div>
  )
}

// Mon plan média en détail : sous chaque campagne, ses ad sets et ses ads, en CBO ou en ABO.
export default async function PlanDetail({ params }: { params: Promise<{ id: string; budget: string }> }) {
  const { id, budget: budgetId } = await params
  const [client, budget, campagnes, comptes, profil] = await Promise.all([lireClient(id), lireBudget(budgetId), listerCampagnes(budgetId), listerComptesPub(), lireProfil()])
  if (!client || !budget || budget.client_id !== client.id) notFound()
  // Un bon de commande créé par le client n'a pas de plan tant que je ne l'ai pas accepté.
  if (budget.etat === 'attente' || budget.etat === 'refuse') notFound()
  const plan = `/clients/${client.id}/budgets/${budget.id}`
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

  return (
    <>
      <Entete retour={{ href: plan, label: 'Plan média' }} titre="Plan média, en détail" sous={`${nomBudget(budget)}, ${client.nom}. Sous chaque campagne, ses ad sets et ses ads.`} />
      {campagnes.length === 0 && <p className="sous">Aucune campagne pour l’instant. Ajoute-les depuis le plan média.</p>}
      {campagnes.map((c) => {
        const compte = compteDe(comptes, c.compte_id)
        const [, maxAds] = limiteDe(profil.limites_ads, c.plateforme)
        const abo = c.mode === 'abo'
        const suivi = avancement(c)
        return (
          <section key={c.id} className="pile">
            <div className="ligne entre">
              <div className="ligne">
                <Link href={`/plan/campagne?id=${c.id}`} style={{ color: 'inherit' }}>
                  <NomCampagne nom={c.nom} />
                </Link>
                {c.meta_campagne_id && !c.meta_publiee_le ? (
                  <Pastille genre="attention" icone="horloge">
                    Brouillon sur Meta
                  </Pastille>
                ) : (
                  <PastilleCampagne etat={c.etat} />
                )}
              </div>
              <div className="ligne">
                <LienBouton href={`/plan/adset?campagne=${c.id}`} icone="plus">
                  Ajouter un ad set
                </LienBouton>
                {c.adsets.length > 0 && (
                  <LienBouton href={`/plan/ad?campagne=${c.id}`} icone="plus">
                    Ajouter un ad
                  </LienBouton>
                )}
              </div>
            </div>
            <dl className="coordonnees">
              <div>
                <dt>Dates</dt>
                <dd>{c.debut && c.fin ? `du ${dateFr(c.debut)} au ${dateFr(c.fin)}` : c.debut ? `à partir du ${dateFr(c.debut)}` : 'À fixer'}</dd>
              </div>
              <div>
                <dt>Compte pub</dt>
                <dd>{compte ? `${compte.nom}, ${(compte.devise_meta ?? compte.devise).toLowerCase()}` : '—'}</dd>
              </div>
              <div>
                <dt>Budget pub</dt>
                <dd>{usd(c.budget_usd)}</dd>
              </div>
              <div>
                {/* Au prix client (maquettes validées le 29/12/2026), le coût en dollars en est tiré. */}
                <dt>{Number(c.prix_client) > 0 ? 'Prix client' : 'Coût de la période'}</dt>
                <dd>{Number(c.prix_client) > 0 ? `${ecrirePrix(Number(c.prix_client))}\u00a0DA, soit ${coutDe(c)}` : coutDe(c)}</dd>
              </div>
              <div>
                <dt>Objectif calculé</dt>
                <dd>{c.objectif_calcule > 0 ? `${nombre(c.objectif_calcule)} ${resultatsDe(c)}` : '—'}</dd>
              </div>
              <div>
                <dt>Mode de budget</dt>
                <dd>{abo ? 'ABO : budget par ad set' : 'CBO : budget sur la campagne'}</dd>
              </div>
              <div>
                <dt>Ad sets et ads</dt>
                <dd>{structure(c).split(', ').slice(1).join(', ')}</dd>
              </div>
            </dl>
            {c.adsets.length === 0 ? (
              <p className="sous">Aucun ad set pour l’instant. Ajoute d’abord un ad set, puis ses ads.</p>
            ) : (
              <div className="tableau bloc">
                <table style={{ minWidth: 1080 }}>
                  <thead>
                    <tr>
                      <th scope="col">Ad set ou ad</th>
                      <th scope="col">Ciblage ou créatif</th>
                      <th scope="col">Lien de destination</th>
                      <th scope="col">UTM</th>
                      <th scope="col" className="num">
                        Budget
                      </th>
                      <th scope="col" className="num">
                        Objectif calculé
                      </th>
                      <th scope="col" className="num">
                        Résultat
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.adsets.flatMap((a) => [
                      <tr key={a.id}>
                        <td>
                          <div className="deux-lignes">
                            <Link href={`/plan/adset?campagne=${c.id}&id=${a.id}`} className="lien fort">
                              Ad set {a.ordre}
                            </Link>
                            <span className="petit">…_AS{a.ordre}</span>
                            <span className="petit">
                              {pluriel(a.ads.length, 'ad')}
                              {maxAds !== null ? ` sur ${nombre(maxAds)} possibles` : ''}
                            </span>
                            {c.etat !== 'terminee' && (
                              <Link href={`/plan/copies?campagne=${c.id}&adset=${a.id}`} className="lien petit">
                                Dupliquer
                              </Link>
                            )}
                          </div>
                        </td>
                        <td>{a.ciblage || <span className="sous">—</span>}</td>
                        <td className="sous">—</td>
                        <td className="sous">—</td>
                        <td className="num">{abo ? <span className="fort">{usd(a.budget_usd ?? 0)}</span> : <span className="sous">Sur la campagne</span>}</td>
                        <td className="num">
                          {abo ? (
                            <div className="deux-lignes">
                              <span className="fort">{nombre(a.objectif_calcule ?? 0)}</span>
                              <span className="petit">{resultatsDe(c)}</span>
                            </div>
                          ) : (
                            <span className="sous">Sur la campagne</span>
                          )}
                        </td>
                        <td className="num">
                          <div className="deux-lignes">
                            <span className="fort">{nombre(a.ads.reduce((t, x) => t + x.resultat, 0))}</span>
                            {abo && (a.objectif_calcule ?? 0) > 0 && (
                              <span className="petit">{Math.round((a.ads.reduce((t, x) => t + x.resultat, 0) / (a.objectif_calcule ?? 1)) * 100)}&nbsp;% de l’objectif</span>
                            )}
                          </div>
                        </td>
                      </tr>,
                      ...a.ads.map((ad) => {
                        const utm = ad.lien_type === 'site' && ad.lien_url ? utmAd(c.plateforme, c.nom, a.ordre, ad.ordre) : null
                        return (
                          <tr key={ad.id}>
                            <td style={{ paddingLeft: 44 }}>
                              <div className="deux-lignes">
                                <Link href={`/plan/ad?campagne=${c.id}&id=${ad.id}`} className="lien fort">
                                  Ad {ad.ordre}
                                </Link>
                                <span className="petit">
                                  …_AS{a.ordre}_AD{ad.ordre}
                                </span>
                                {c.etat !== 'terminee' && (
                                  <Link href={`/plan/copies?campagne=${c.id}&ad=${ad.id}`} className="lien petit">
                                    Dupliquer
                                  </Link>
                                )}
                              </div>
                            </td>
                            <td>
                              <Creatif ad={ad} />
                            </td>
                            <td>
                              {ad.lien_type === 'aucun' ? (
                                <span className="sous">Pas de lien : les interactions se font sur la publication</span>
                              ) : (
                                <div className="deux-lignes">
                                  <a href={ad.lien_url} target="_blank" rel="noreferrer" className="lien fort">
                                    {nom(LIENS, ad.lien_type)}
                                  </a>
                                  <span className="petit" style={{ overflowWrap: 'anywhere' }}>
                                    {court(ad.lien_url)}
                                  </span>
                                </div>
                              )}
                            </td>
                            <td>
                              {utm ? (
                                <div className="deux-lignes" style={{ alignItems: 'flex-start' }}>
                                  <span className="fort">
                                    {utm.source}, {utm.medium}
                                  </span>
                                  <span className="petit" style={{ overflowWrap: 'anywhere' }}>
                                    {utm.campaign}
                                  </span>
                                  <span className="petit">{utm.content}</span>
                                  <Copier texte={lienFinal(ad.lien_url, utm)} label="Copier le lien final" />
                                </div>
                              ) : (
                                <span className="sous">{ad.lien_type === 'aucun' ? 'Pas d’UTM' : `Pas d’UTM : la destination est ${nom(LIENS, ad.lien_type)}`}</span>
                              )}
                            </td>
                            <td className="num sous">—</td>
                            <td className="num sous">—</td>
                            <td className="num">{nombre(ad.resultat)}</td>
                          </tr>
                        )
                      }),
                    ])}
                  </tbody>
                </table>
              </div>
            )}
            {c.etat !== 'alancer' && (
              <p className="petit" style={{ textAlign: 'right' }}>
                Résultat de la campagne : <span className="fort">{nombre(suivi.resultat)} {resultatsDe(c)}</span>
                {c.objectif_calcule > 0 ? `, ${suivi.partObjectif}\u00A0% de l’objectif` : ''}
              </p>
            )}
          </section>
        )
      })}
      <Remarque>Chaque campagne a son mode de budget. En CBO, le budget et l’objectif calculé sont sur la campagne. En ABO, ils sont sur chaque ad set, et la campagne fait le total.</Remarque>
      <Remarque>Les résultats arrivent par ad, avec l’import : Rubis fait le total par ad set, puis par campagne. En ABO, l’ad set a aussi son objectif.</Remarque>
      <Remarque>Le lien de destination, les UTM et le créatif sont sur chaque ad. Dans les UTM, la dernière ligne dit la place de l’ad dans sa campagne.</Remarque>
      <Remarque>Les noms se composent tout seuls, à partir du nom de la campagne : il finit par _AS1 pour l’ad set, puis par _AS1_AD1 pour l’ad.</Remarque>
      <Remarque>Rubis compte les ad sets et les ads, et bloque au-dessus de ta limite pour la plateforme. Tu règles ces limites dans Mes informations.</Remarque>
    </>
  )
}
