// Les projets dans l'espace du client (maquettes validées le 18/12/2026, « Côté client ») : ce que nous attendons de lui, ses
// projets et leur avancement, les prochaines étapes clés, ses livrables (les pages publiées) ; et un projet : son brief, ses
// pages publiées, sa partie Ads en dinars, ses étapes clés. Jamais de dollars, de taux, de notes internes ni de mes tâches.
import Link from 'next/link'
import { trouverObjectif } from '@/lib/ads'
import { aujourdhui, dateFr } from '@/lib/calculs'
import type { CampagneClient, MesAds } from '@/lib/espace-client'
import type { PageClient, ProjetClient, TacheClient } from '@/lib/espace-projets'
import { da, nombre } from '@/lib/format'
import { ICONE_PAGE, jourMois, parMois, type ObjectifMission } from '@/lib/missions'
import { lignePublication, parDatePublication, resumePublications } from '@/lib/publications'
import { PastilleCampagneClient } from './espace'
import { CalendrierPublications, ListePublications, MoisPublications } from './Publications'
import { Pastille } from './pastilles'
import { ChampsBrief, ChampsBriefPage, DateTache, DefinitionsBrief, DetailsBlocs, JaugeProjet, PastilleStatut, ScriptsVideos, TableVisuels } from './Projets'
import { Entete, Icone, classeBouton } from './ui'

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`
const pct = (p: Pick<ProjetClient, 'fait' | 'total'>) => (p.total ? Math.round((100 * p.fait) / p.total) : 0)

// « base » : /espace pour le client, /apercu/<client> dans la vue client de sa fiche (rien ne s'y envoie).
type Base = { base: string }

// ---------- Ce que nous attendons de lui ----------

function LigneAFaire({ p, t, base, vue }: Base & { p: ProjetClient; t: TacheClient; vue?: boolean }) {
  return (
    <li>
      <span className="pj-ic">
        <Icone nom="personne" taille={17} />
      </span>
      <div className="deux-lignes pj-flex">
        <span className="fort">{t.titre}</span>
        <span className="petit">{p.nom}</span>
      </div>
      <span className="petit">Pour le {dateFr(t.date)}</span>
      {/* Dans la vue client de sa fiche, rien ne s'envoie : le bouton se montre sans s'ouvrir. */}
      {vue ? (
        <span className={classeBouton('secondaire', 'petit')} aria-disabled="true">
          <Icone nom="coche" taille={15} />
          C’est fait
        </span>
      ) : (
        <Link className={classeBouton('secondaire', 'petit')} href={`${base}/projets/fait?tache=${t.id}&projet=${p.id}`} scroll={false}>
          <Icone nom="coche" taille={15} />
          C’est fait
        </Link>
      )}
    </li>
  )
}

function AFaire({ lignes, base, vue }: Base & { lignes: { p: ProjetClient; t: TacheClient }[]; vue?: boolean }) {
  if (!lignes.length) return null
  return (
    <section className="pile">
      <div className="ligne entre">
        <h2>À faire de votre côté</h2>
        <span className="pj-compte">{pluriel(lignes.length, 'tâche')}</span>
      </div>
      <div className="pj-bord">
        <ul className="pj-liste">
          {lignes.map(({ p, t }) => (
            <LigneAFaire key={t.id} p={p} t={t} base={base} vue={vue} />
          ))}
        </ul>
      </div>
    </section>
  )
}

// Un projet dont rien n'est encore publié (ni son brief ni une page) : « En préparation » pour le client (maquette du 21/12/2026).
export const rienDePublie = (p: Pick<ProjetClient, 'statut' | 'brief' | 'pages'>) => p.statut !== 'termine' && !p.brief && p.pages.length === 0
export function PastilleProjetClient({ p }: { p: Pick<ProjetClient, 'statut' | 'brief' | 'pages'> }) {
  return rienDePublie(p) ? (
    <Pastille genre="discret" icone="horloge">
      En préparation
    </Pastille>
  ) : (
    <PastilleStatut m={p} />
  )
}

const aFaireDe = (p: ProjetClient) => p.taches.filter((t) => t.responsable === 'client' && t.etat !== 'fait').sort((a, b) => a.date.localeCompare(b.date))

// ---------- La page « Projets » ----------

export function CorpsProjets({ projets, base, vue }: Base & { projets: ProjetClient[]; vue?: boolean }) {
  const aFaire = projets.flatMap((p) => aFaireDe(p).map((t) => ({ p, t })))
  // Les étapes clés à venir, sans ses propres tâches : elles sont déjà dans « À faire de votre côté ».
  const etapes = projets
    .flatMap((p) => p.taches.filter((t) => t.cle && t.etat !== 'fait' && t.responsable !== 'client').map((t) => ({ p, t })))
    .sort((a, b) => a.t.date.localeCompare(b.t.date))
  const livrables = projets.flatMap((p) => p.pages.map((g) => ({ p, g }))).sort((a, b) => b.g.publiee_le.localeCompare(a.g.publiee_le))
  return (
    <>
      <Entete titre="Projets" sous="Vos projets, leur avancement et ce que nous attendons de vous." />
      {projets.length === 0 ? (
        <div className="pj-vide">
          <Icone nom="dossier" taille={24} />
          <span className="fort">Aucun projet pour l’instant.</span>
        </div>
      ) : (
        <>
          <AFaire lignes={aFaire} base={base} vue={vue} />
          <div className="pj-galerie">
            {projets.map((p) => {
              const n = aFaireDe(p).length
              // Rien n'est encore publié : la carte le dit, sans avancement ni lien.
              if (rienDePublie(p))
                return (
                  <div key={p.id} className="carte pj-carte">
                    <div className="ligne entre">
                      <span className="pj-ic">
                        <Icone nom="dossier" taille={18} />
                      </span>
                      <PastilleProjetClient p={p} />
                    </div>
                    <div className="deux-lignes">
                      <span className="pj-titre">{p.nom}</span>
                      <span className="petit">
                        {dateFr(p.debut)}
                        {p.fin ? ` au ${dateFr(p.fin)}` : ''}
                      </span>
                    </div>
                    <span className="petit">Rien n’est encore publié</span>
                    {n > 0 && (
                      <div className="ligne entre pj-pied">
                        <span />
                        <Pastille genre="attention" icone="horloge">
                          {n} à faire
                        </Pastille>
                      </div>
                    )}
                  </div>
                )
              return (
                <Link key={p.id} className="carte pj-carte" href={`${base}/projets/${p.id}`}>
                  <div className="ligne entre">
                    <span className="pj-ic">
                      <Icone nom="dossier" taille={18} />
                    </span>
                    <PastilleProjetClient p={p} />
                  </div>
                  <div className="deux-lignes">
                    <span className="pj-titre">{p.nom}</span>
                    <span className="petit">
                      {dateFr(p.debut)}
                      {p.fin ? ` au ${dateFr(p.fin)}` : ''}
                    </span>
                  </div>
                  <JaugeProjet fait={p.fait} total={p.total} sansCompte />
                  <span className="petit">{pluriel(p.pages.length, 'page publiée', 'pages publiées')}</span>
                  <div className="ligne entre pj-pied">
                    {p.devis || p.facture ? (
                      <span className="pj-lien">
                        <Icone nom={p.devis ? 'devis' : 'facture'} taille={15} />
                        {p.devis ?? p.facture}
                      </span>
                    ) : (
                      <span />
                    )}
                    {n > 0 && (
                      <Pastille genre="attention" icone="horloge">
                        {n} à faire
                      </Pastille>
                    )}
                  </div>
                </Link>
              )
            })}
          </div>
          <div className="pj-deux">
            <section className="pile">
              <div className="ligne entre">
                <h2>Prochaines étapes</h2>
                <span className="pj-compte">{etapes.length}</span>
              </div>
              <div className="pj-bord">
                {etapes.length ? (
                  <ul className="pj-liste">
                    {etapes.map(({ p, t }) => (
                      <li key={t.id}>
                        <DateTache iso={t.date} />
                        <div className="deux-lignes pj-flex">
                          <span className="fort">{t.titre}</span>
                          <span className="petit">{p.nom}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="sous" style={{ padding: '14px 24px' }}>
                    Aucune étape à venir.
                  </p>
                )}
              </div>
            </section>
            <section className="pile">
              <div className="ligne entre">
                <h2>Livrables</h2>
                <span className="pj-compte">{pluriel(livrables.length, 'publié')}</span>
              </div>
              <div className="pj-bord pj-defile">
                {livrables.length ? (
                  <ul className="pj-liste">
                    {livrables.map(({ p, g }) => (
                      <li key={g.id}>
                        <span className="pj-ic">
                          <Icone nom={ICONE_PAGE[g.genre]} taille={17} />
                        </span>
                        <div className="deux-lignes pj-flex">
                          <span className={g.annulee ? 'fort barre' : 'fort'}>{g.titre}</span>
                          <span className="petit">
                            {p.nom}, {g.annulee ? 'annulée' : `le ${dateFr(g.publiee_le)}`}
                          </span>
                        </div>
                        <Link className={classeBouton('secondaire', 'petit')} href={`${base}/projets/${p.id}?page=${g.id}`}>
                          <Icone nom="oeil" taille={15} />
                          Voir
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="sous" style={{ padding: '14px 24px' }}>
                    Rien n’est encore publié.
                  </p>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </>
  )
}

// ---------- Un projet ----------

// Les campagnes du budget du projet, en dinars, comme dans sa page Ads.
type LigneAds = { c: CampagneClient; genre: string; par: string; cpm: boolean }
const lignesAds = (ads: MesAds, budgetId: string | null): LigneAds[] =>
  budgetId
    ? ads.campagnes
        .filter((c) => c.budget_id === budgetId)
        .map((c) => {
          const o = trouverObjectif(c.objectif)
          return { c, genre: o?.resultats ?? 'résultats', par: o?.cpm ? `les 1\u00a0000 ${(o?.resultats ?? 'impressions').split(' ')[0]}` : `par ${o?.par || 'résultat'}`, cpm: Boolean(o?.cpm) }
        })
    : []

// Le prix client d'une campagne, quand je l'ai saisi : son client le voit comme coût par résultat.
const prixDe = (c: CampagneClient) => (Number(c.prix_client) > 0 ? Number(c.prix_client) : null)

function resultat(o: ObjectifMission, lignes: LigneAds[]) {
  const siennes = lignes.filter((l) => l.genre === o.resultats)
  const total = siennes.reduce((s, l) => s + l.c.resultat, 0)
  if (o.mesure === 'resultats') return { valeur: total, atteint: total >= o.cible, pct: o.cible > 0 ? Math.round((100 * total) / o.cible) : 0 }
  if (total <= 0) return { valeur: null, atteint: false, pct: 0 }
  // Au prix client (maquettes validées le 29/12/2026) quand chaque campagne a le sien, pondéré par les objectifs ; sinon le coût réel.
  const prix = siennes.every((l) => prixDe(l.c) !== null && l.c.objectif_calcule > 0)
    ? siennes.reduce((s, l) => s + (prixDe(l.c) as number) * l.c.objectif_calcule, 0) / siennes.reduce((s, l) => s + l.c.objectif_calcule, 0)
    : null
  const cout = prix ?? siennes.reduce((s, l) => s + l.c.consomme_da, 0) / total
  return { valeur: cout, atteint: cout <= o.cible, pct: o.cible > 0 ? Math.round((100 * cout) / o.cible) : 0 }
}

function ObjectifsClient({ p, lignes, lienPlan }: { p: ProjetClient; lignes: LigneAds[]; lienPlan: string | null }) {
  if (!p.objectifs.length) return null
  const enCours = p.statut !== 'termine'
  return (
    <section className="pile">
      <h2>Objectifs et résultats</h2>
      <div className="pj-bord">
        <ul className="pj-liste">
          {p.objectifs.map((o) => {
            const r = resultat(o, lignes)
            return (
              <li key={o.id}>
                <div className="deux-lignes pj-flex">
                  <span className="fort">{o.label}</span>
                  <span className="petit">{o.mesure === 'cout' ? `Objectif : moins de ${da(o.cible)}` : `Objectif : ${nombre(o.cible)}`}</span>
                  {o.mesure === 'resultats' && (
                    <div className={`rythme-jauge${r.atteint ? ' fini' : ''}`} style={{ marginTop: 8 }}>
                      <i style={{ width: `${Math.min(100, r.pct)}%` }} />
                    </div>
                  )}
                </div>
                <div className="pj-droite">
                  <span className="pj-valeur-petite">{r.valeur === null ? '—' : o.mesure === 'cout' ? da(r.valeur) : nombre(r.valeur)}</span>
                  {r.atteint ? (
                    <Pastille genre="ok" icone="coche">
                      {o.mesure === 'cout' ? 'Atteint' : `Atteint, ${r.pct}\u00a0%`}
                    </Pastille>
                  ) : r.valeur === null ? null : enCours ? (
                    <Pastille genre="neutre" icone="demi">
                      {o.mesure === 'cout' ? 'En cours' : `${r.pct}\u00a0% à mi-parcours`}
                    </Pastille>
                  ) : (
                    <Pastille genre="discret" icone="horloge">
                      {o.mesure === 'cout' ? 'Au-dessus' : `${r.pct}\u00a0%`}
                    </Pastille>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
      {lienPlan && (
        <Link className="lien-rouge" href={lienPlan} style={{ alignSelf: 'flex-start' }}>
          Voir le plan média et les campagnes
        </Link>
      )}
    </section>
  )
}

function PlanMediaClient({ ads, p, base }: Base & { ads: MesAds; p: ProjetClient }) {
  const budget = ads.budgets.find((b) => b.id === p.budget_id)
  if (!budget) return null
  const lignes = lignesAds(ads, p.budget_id)
  const part = budget.budget > 0 ? Math.round((100 * budget.consomme) / budget.budget) : 0
  const ouvert = budget.etat === 'ouvert'
  return (
    <section className="pile">
      <div className="ligne entre">
        <div className="ligne" style={{ gap: 10 }}>
          <h2>Plan média</h2>
          {(budget.facture_numero || budget.numero) && (
            <span className="pj-lien">
              <Icone nom="facture" taille={15} />
              {budget.genre === 'bc' ? budget.numero : budget.facture_numero}
            </span>
          )}
          {ouvert ? (
            <Pastille genre="ok" icone="coche">
              Budget ouvert
            </Pastille>
          ) : (
            <Pastille genre="neutre" icone="coche">
              Budget terminé
            </Pastille>
          )}
        </div>
        <Link className="pj-lien" href={`${base}/ads`}>
          <Icone nom="megaphone" taille={15} />
          Ouvrir dans Ads
        </Link>
      </div>
      <div className="pj-chiffres">
        <div className="pj-chiffre">
          <span className="petit">Budget disponible</span>
          <span className="pj-valeur">{da(Math.max(0, budget.budget - budget.consomme))}</span>
          <span className="petit">sur {da(budget.budget)} payés</span>
        </div>
        <div className="pj-chiffre">
          <span className="petit">Budget consommé</span>
          <span className="pj-valeur">{da(budget.consomme)}</span>
          <span className="petit">{part}&nbsp;% du budget</span>
          <div className={`rythme-jauge${ouvert ? '' : ' fini'}`} style={{ marginTop: 6 }}>
            <i style={{ width: `${Math.min(100, part)}%` }} />
          </div>
        </div>
        <div className="pj-chiffre">
          <span className="petit">Budget payé</span>
          <span className="pj-valeur">{da(budget.budget)}</span>
          {budget.paye_le && <span className="petit">Paiement reçu le {dateFr(budget.paye_le)}</span>}
        </div>
      </div>
      {lignes.length > 0 && (
        <>
          <h3 style={{ margin: 0 }}>Campagnes</h3>
          <div className="tableau bloc buying-table serre">
            <table>
              <thead>
                <tr>
                  <th scope="col">Campagne</th>
                  <th scope="col">État</th>
                  <th scope="col" className="num">
                    Résultats
                  </th>
                  <th scope="col" className="num">
                    Objectif calculé
                  </th>
                  <th scope="col" className="num">
                    Écart
                  </th>
                  <th scope="col" className="num">
                    Coût par résultat
                  </th>
                  <th scope="col" className="num">
                    Budget consommé
                  </th>
                </tr>
              </thead>
              <tbody>
                {lignes.map(({ c, genre, par, cpm }) => {
                  const lancee = c.etat !== 'alancer'
                  const d = c.resultat - c.objectif_calcule
                  const cout = prixDe(c) ?? (c.resultat > 0 && c.consomme_da > 0 ? (c.consomme_da / c.resultat) * (cpm ? 1000 : 1) : null)
                  return (
                    <tr key={c.id}>
                      <td>
                        <div className="deux-lignes">
                          <span className="fort">{c.nom}</span>
                          <span className="petit">
                            {c.plateforme}, {c.objectif}
                          </span>
                        </div>
                      </td>
                      <td>
                        <PastilleCampagneClient etat={c.etat} />
                      </td>
                      <td className="num">
                        {lancee ? (
                          <div className="deux-lignes">
                            <span className="fort">{nombre(c.resultat)}</span>
                            <span className="petit">{genre}</span>
                          </div>
                        ) : (
                          <span className="sous">—</span>
                        )}
                      </td>
                      <td className="num">
                        {c.objectif_calcule > 0 ? (
                          <div className="deux-lignes">
                            <span className="fort">{nombre(c.objectif_calcule)}</span>
                            <span className="petit">{genre}</span>
                          </div>
                        ) : (
                          <span className="sous">—</span>
                        )}
                      </td>
                      <td className="num">
                        {lancee && c.objectif_calcule > 0 ? (
                          <div className="deux-lignes" style={{ alignItems: 'flex-end' }}>
                            <span className="fort" style={{ color: d >= 0 ? 'var(--vert)' : undefined }}>
                              {d >= 0 ? '+' : '−'}
                              {nombre(Math.abs(d))}
                            </span>
                            <span className="petit">{Math.round((c.resultat / c.objectif_calcule) * 100)}&nbsp;% de l’objectif</span>
                          </div>
                        ) : (
                          <span className="sous">—</span>
                        )}
                      </td>
                      <td className="num">
                        {cout !== null ? (
                          <div className="deux-lignes">
                            <span className="fort">{Math.abs(cout) >= 10 ? da(cout) : `${cout.toFixed(2).replace('.', ',')}\u00a0DA`}</span>
                            <span className="petit">{par}</span>
                          </div>
                        ) : (
                          <span className="sous">—</span>
                        )}
                      </td>
                      <td className="num">
                        {lancee ? (
                          <div className="deux-lignes">
                            <span className="fort">{da(c.consomme_da)}</span>
                            <span className="petit">{c.budget_da > 0 ? `${Math.round((100 * c.consomme_da) / c.budget_da)}\u00a0% de son budget` : ''}</span>
                          </div>
                        ) : (
                          <div className="deux-lignes">
                            <span className="sous">—</span>
                            <span className="petit">sur {da(c.budget_da)}</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

function EntetePageClient({ g }: { g: PageClient }) {
  const remplis = ChampsBriefPage.filter(([cle]) => (g.brief as Record<string, string>)[cle])
  return (
    <section className="pile">
      <div className="ligne" style={{ gap: 10 }}>
        <span className="pj-ic">
          <Icone nom={ICONE_PAGE[g.genre]} taille={18} />
        </span>
        <h2 className={g.annulee ? 'barre' : undefined}>{g.titre}</h2>
        {g.annulee ? (
          <Pastille genre="discret" icone="croix">
            Annulée
          </Pastille>
        ) : (
          <Pastille genre="ok" icone="coche">
            Publiée le {dateFr(g.publiee_le)}
          </Pastille>
        )}
      </div>
      {(remplis.length > 0 || g.echeance) && (
        <dl className="coordonnees">
          {remplis.map(([cle, label]) => (
            <div key={cle}>
              <dt>{label}</dt>
              <dd style={{ whiteSpace: 'pre-line' }}>{(g.brief as Record<string, string>)[cle]}</dd>
            </div>
          ))}
          {g.echeance && (
            <div>
              <dt>Échéance</dt>
              <dd>{dateFr(g.echeance)}</dd>
            </div>
          )}
        </dl>
      )}
    </section>
  )
}

function DetailsClient({ g, titre = 'Détails' }: { g: PageClient; titre?: string }) {
  if (!g.blocs.length) return null
  return (
    <section className="pile">
      <h2>{titre}</h2>
      <div className="pj-doc">
        <DetailsBlocs blocs={g.blocs} titreSection={titre} />
      </div>
    </section>
  )
}

// La page Publications vue par le client (maquette du 27/12/2026) : ses publications datées, en calendrier (par défaut) ou en
// liste, sans rien à planifier ni à relier. Le mois : celui de la prochaine publication, sinon de la dernière.
function PublicationsClient({ g, lien, affichage, mois: demande }: { g: PageClient; lien: string; affichage: string; mois: string }) {
  const jour = aujourdhui()
  const lignes = g.publications.map((x) => lignePublication(x, x, '')).sort(parDatePublication)
  const vue = affichage === 'liste' ? 'liste' : 'calendrier'
  const valide = /^\d{4}-(0[1-9]|1[0-2])$/.test(demande)
  const datees = lignes.map((l) => l.date).filter((d): d is string => Boolean(d))
  const mois = valide ? demande : (datees.find((d) => d >= jour) ?? datees[datees.length - 1] ?? jour).slice(0, 7)
  const adresse = (o: { vue?: string; mois?: string }) => {
    const v = o.vue ?? vue
    const q = new URLSearchParams({ page: g.id })
    if (v === 'liste') q.set('vue', 'liste')
    if (v === 'calendrier' && (o.mois || valide)) q.set('mois', o.mois ?? mois)
    return `${lien}?${q.toString()}`
  }
  return (
    <section className="pile" style={{ gap: 14 }}>
      <div className="pu-barre">
        <div className="ligne" style={{ gap: 16 }}>
          <nav className="segment controle pj-segment" aria-label="Affichage des publications">
            <Link href={adresse({ vue: 'calendrier' })} aria-current={vue === 'calendrier' ? 'true' : undefined} scroll={false}>
              Calendrier
            </Link>
            <Link href={adresse({ vue: 'liste' })} aria-current={vue === 'liste' ? 'true' : undefined} scroll={false}>
              Liste
            </Link>
          </nav>
          {vue === 'calendrier' ? <MoisPublications mois={mois} lienMois={(x) => adresse({ mois: x })} /> : <span className="pj-compte">{resumePublications(lignes)}</span>}
        </div>
      </div>
      {vue === 'calendrier' ? (
        <>
          <div className="pu-legende">
            <span>
              <i className="pu-point publiee" />
              Publiée
            </span>
            <span>
              <i className="pu-point programmee" />
              Programmée
            </span>
            <span>
              <i className="pu-point" />
              Prête
            </span>
          </div>
          <CalendrierPublications lignes={lignes} mois={mois} jour={jour} />
        </>
      ) : (
        <ListePublications lignes={lignes} voirPost />
      )}
    </section>
  )
}

export function CorpsProjet({ p, ads, base, onglet, vue, affichage = '', mois = '' }: Base & { p: ProjetClient; ads: MesAds; onglet: string; vue?: boolean; affichage?: string; mois?: string }) {
  const page = p.pages.find((g) => g.id === onglet) ?? null
  const surPlanning = onglet === 'planning'
  const lien = `${base}/projets/${p.id}`
  const prochaine = p.taches.filter((t) => t.cle && t.etat !== 'fait').sort((a, b) => a.date.localeCompare(b.date))[0]
  const lignes = lignesAds(ads, p.budget_id)
  const pageAds = p.pages.find((g) => g.genre === 'ads')
  const aFaire = aFaireDe(p).map((t) => ({ p, t }))
  const etapes = p.taches.filter((t) => t.cle)
  return (
    <>
      <Entete retour={{ href: `${base}/projets`, label: 'Projets' }} titre={p.nom} etiquette={<PastilleProjetClient p={p} />} sous={`${dateFr(p.debut)}${p.fin ? ` au ${dateFr(p.fin)}` : ''}`} />
      <div className="tuiles">
        <div className="tuile-chiffre">
          <div className="valeur">{pct(p)}&nbsp;%</div>
          <div className="label">Avancement</div>
          <div className={`rythme-jauge${p.total && p.fait === p.total ? ' fini' : ''}`} style={{ marginTop: 12 }}>
            <i style={{ width: `${pct(p)}%` }} />
          </div>
        </div>
        <div className="tuile-chiffre">
          <div className="valeur">{p.devis ?? p.facture ?? '—'}</div>
          <div className="label">{p.devis ? 'Lié au devis' : p.facture ? 'Lié à la facture' : 'Devis'}</div>
          {p.devis && <div className="petit">{p.devis_accepte_le ? `Accepté le ${dateFr(p.devis_accepte_le)}` : p.devis_date ? `Du ${dateFr(p.devis_date)}` : ''}</div>}
        </div>
        <div className="tuile-chiffre">
          {p.statut === 'termine' ? (
            <>
              <div className="valeur">{p.termine_le ? dateFr(p.termine_le) : '—'}</div>
              <div className="label">Terminé le</div>
            </>
          ) : prochaine ? (
            <>
              <div className="valeur">{dateFr(prochaine.date)}</div>
              <div className="label">Prochaine étape clé</div>
              <div className="petit">{prochaine.titre}</div>
            </>
          ) : (
            <>
              <div className="valeur">—</div>
              <div className="label">Prochaine étape clé</div>
            </>
          )}
        </div>
      </div>
      <nav className="onglets controle" aria-label="Pages du projet" style={{ alignSelf: 'flex-start' }}>
        <Link href={lien} aria-current={!page && !surPlanning ? 'true' : undefined} scroll={false}>
          Brief
        </Link>
        {p.pages.map((g) => (
          <Link key={g.id} href={`${lien}?page=${g.id}`} aria-current={page?.id === g.id ? 'true' : undefined} className={g.annulee ? 'sv-onglet-annule' : undefined} scroll={false}>
            {g.titre}
          </Link>
        ))}
        <Link href={`${lien}?page=planning`} aria-current={surPlanning ? 'true' : undefined} scroll={false}>
          Planning
        </Link>
      </nav>

      {page ? (
        <>
          <EntetePageClient g={page} />
          {page.genre === 'ads' && <PlanMediaClient ads={ads} p={p} base={base} />}
          {page.genre === 'publications' && <PublicationsClient g={page} lien={lien} affichage={affichage} mois={mois} />}
          {page.genre === 'creatives' && page.videos.length > 0 && (
            <section className="pile">
              <div className="ligne entre">
                <h2>Scripts des vidéos</h2>
                <span className="pj-compte">{pluriel(page.videos.length, 'vidéo')}</span>
              </div>
              <ScriptsVideos videos={page.videos} />
            </section>
          )}
          {page.genre === 'design' && page.visuels.length > 0 && (
            <section className="pile">
              <div className="ligne entre">
                <h2>Visuels</h2>
                <span className="pj-compte">{pluriel(page.visuels.length, 'visuel')}</span>
              </div>
              <div className="pj-bord">
                <TableVisuels visuels={page.visuels} />
              </div>
            </section>
          )}
          <DetailsClient g={page} titre={page.genre === 'design' ? 'Charte et formats' : page.genre === 'ads' ? 'Règles' : 'Détails'} />
        </>
      ) : surPlanning ? (
        <section className="pile">
          <div className="ligne entre">
            <div className="ligne" style={{ gap: 10 }}>
              <span className="pj-ic">
                <Icone nom="planning" taille={18} />
              </span>
              <h2>Étapes clés</h2>
            </div>
            <span className="pj-compte">{pluriel(etapes.length, 'étape')}</span>
          </div>
          <div className="pj-bord pj-defile haut">
            {etapes.length ? (
              <ul className="pj-liste">
                {parMois(etapes).flatMap((g) => [
                  <li key={g.mois} className="pj-mois">
                    {g.mois}
                  </li>,
                  ...g.taches.map((t) => (
                    <li key={t.id}>
                      <DateTache iso={t.date} />
                      <div className="deux-lignes pj-flex">
                        <span className="fort">{t.titre}</span>
                      </div>
                      {t.etat === 'fait' ? (
                        <Pastille genre="ok" icone="coche">
                          Fait
                        </Pastille>
                      ) : (
                        <Pastille genre="discret" icone="horloge">
                          À venir
                        </Pastille>
                      )}
                    </li>
                  )),
                ])}
              </ul>
            ) : (
              <p className="sous" style={{ padding: '14px 24px' }}>
                Aucune étape clé pour l’instant.
              </p>
            )}
          </div>
        </section>
      ) : (
        <>
          <AFaire lignes={aFaire} base={base} vue={vue} />
          {p.brief ? (
            p.objectifs.length ? (
              <div className="pj-brief-grille">
                <section className="pile">
                  <h2>Brief</h2>
                  <DefinitionsBrief brief={p.brief} champs={ChampsBrief} />
                </section>
                <div className="pj-colonne">
                  <ObjectifsClient p={p} lignes={lignes} lienPlan={pageAds ? `${lien}?page=${pageAds.id}` : null} />
                </div>
              </div>
            ) : (
              <section className="pile">
                <h2>Brief</h2>
                <DefinitionsBrief brief={p.brief} champs={ChampsBrief} />
              </section>
            )
          ) : (
            !aFaire.length && (
              <div className="pj-vide">
                <Icone nom="dossier" taille={24} />
                <span className="fort">Le brief n’est pas encore publié.</span>
              </div>
            )
          )}
        </>
      )}
    </>
  )
}

// La date courte d'une tâche, pour la fenêtre « C'est fait ».
export const pourLe = (t: Pick<TacheClient, 'date'>) => jourMois(t.date)
