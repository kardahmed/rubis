import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { partagerPage, publier } from '@/app/(app)/clients/projets-actions'
import { Copier } from '@/components/Copier'
import { FiltresPublications, NotesInternes, ValiderVisuel } from '@/components/FormsMissions'
import { PlanMediaProjet, ObjectifsResultats, pubsDesElements } from '@/components/AdsProjet'
import {
  CalendrierMois,
  CarteListe,
  ChampsBrief,
  ChampsBriefPage,
  DefinitionsBrief,
  DetailsBlocs,
  JaugeProjet,
  LigneBloque,
  ListeTaches,
  PastillePage,
  PastilleStatut,
  PlanningMois,
  TableVisuels,
  iconePage,
} from '@/components/Projets'
import { ListeJournal } from '@/components/JournalSuivi'
import { APlanifier, CalendrierPublications, LegendePublications, ListePublications, MoisPublications } from '@/components/Publications'
import { MenuPage } from '@/components/MenuPage'
import { SuiviVideos, type VideoSuivie } from '@/components/SuiviVideos'
import { Pastille } from '@/components/pastilles'
import { Entete, Icone, LienBouton, classeBouton } from '@/components/ui'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { estIdentifiant, lireClient, lireGroupe } from '@/lib/donnees'
import { origineSite } from '@/lib/donnees-drive'
import { lireJournal, lireLiensMission, lireMission, type MissionComplete } from '@/lib/donnees-missions'
import { PLATEFORMES, avancement, avancementProjet, bloque, jourMois, pageReportee, parDate, prochaineEtape, resumeVideos, resumeVisuels, type EntreeJournal, type PageMission, type Tache } from '@/lib/missions'
import { construirePublications, lignePublication, parDatePublication, pubsDatees, resumePublications, type Categorie } from '@/lib/publications'
import { partSeule } from '@/lib/envoi-publications'
import { lireConnexionMeta } from '@/lib/donnees-meta'
import { lireEnvois } from '@/lib/donnees-envoi-publications'
import { RappelConnexionMeta } from '@/components/RappelMeta'

export const metadata: Metadata = { title: 'Projet' }

type Params = Record<string, string | string[] | undefined>
const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Un projet d'un client (maquettes validées le 18/12/2026) : son en-tête, ses tuiles, ses onglets (Brief, ses pages, Planning).
// L'onglet est dans l'adresse (?page=…) : une fenêtre ouverte par-dessus revient au même onglet.
export default async function PageProjet({ params, searchParams }: { params: Promise<{ id: string; projet: string }>; searchParams: Promise<Params> }) {
  const [{ id, projet }, sp] = await Promise.all([params, searchParams])
  if (!estIdentifiant(id) || !estIdentifiant(projet)) notFound()
  const [client, m] = await Promise.all([lireClient(id), lireMission(projet, id)])
  if (!client) notFound()
  // Un projet de groupe suit la société de son devis : une ancienne adresse y mène encore.
  if (!m) {
    const ailleurs = client.groupe_id ? await lireMission(projet) : null
    const sien = ailleurs && (await lireClient(ailleurs.client_id))
    if (ailleurs && sien?.groupe_id === client.groupe_id) redirect(`/clients/${ailleurs.client_id}/projets/${ailleurs.id}`)
    notFound()
  }
  const groupe = client.groupe_id ? await lireGroupe(client.groupe_id) : null
  const liens = await lireLiensMission(m)
  const jour = aujourdhui()
  const demande = un(sp.page)
  const page = m.pages.find((p) => p.id === demande) ?? null
  const surPlanning = demande === 'planning'
  const base = `/clients/${id}/projets/${m.id}`
  const depuis = page ? page.id : surPlanning ? 'planning' : ''
  // L'avancement du projet compte tout (31/12/2026) : ses tâches faites, ses vidéos publiées et ses visuels livrés.
  const a = avancementProjet(m.taches, m.pages)
  const prochaine = prochaineEtape(m.taches)

  const tuileLien = liens.devis ? (
    <div className="tuile-chiffre">
      <div className="valeur">{liens.devis.numero}</div>
      <div className="label">Lié au devis</div>
      <div className="petit">{liens.devis.statut === 'accepte' && liens.devis.repondu_le ? `Accepté le ${dateFr(liens.devis.repondu_le)}` : `Du ${dateFr(liens.devis.date)}`}</div>
    </div>
  ) : liens.facture ? (
    <div className="tuile-chiffre">
      <div className="valeur">{liens.facture.numero}</div>
      <div className="label">Lié à la facture</div>
      <div className="petit">Du {dateFr(liens.facture.date)}</div>
    </div>
  ) : (
    <div className="tuile-chiffre">
      <div className="valeur">—</div>
      <div className="label">Lié au devis ou à la facture</div>
      <div className="petit">
        <Link href={`${base}/modifier?depuis=${depuis}`} scroll={false}>
          Choisir
        </Link>
      </div>
    </div>
  )

  return (
    <>
      <Entete
        retour={{ href: `/clients/${id}?onglet=projets`, label: groupe?.nom ?? client.nom }}
        titre={m.nom}
        etiquette={<PastilleStatut m={m} />}
        sous={`${dateFr(m.debut)}${m.fin ? ` au ${dateFr(m.fin)}` : ''}`}
        actions={
          <>
            <LienBouton href={`${base}/dupliquer`} icone="copier">
              Dupliquer
            </LienBouton>
            {client.acces !== false && client.type !== 'agence' && (
              <LienBouton href={`/clients/${id}?onglet=vue&cadre=${encodeURIComponent(`projets/${m.id}`)}`} icone="oeil">
                Vue client
              </LienBouton>
            )}
            <LienBouton href={`${base}/modifier?depuis=${depuis}`} icone="crayon">
              Modifier
            </LienBouton>
          </>
        }
      />
      <div className="tuiles">
        <div className="tuile-chiffre">
          <div className="valeur">{a.pct}&nbsp;%</div>
          <div className="label">Avancement</div>
          <div className="petit">
            {a.fait} sur {a.total} {a.total > 1 ? 'éléments' : 'élément'}
          </div>
          <div className={`rythme-jauge${a.total && a.fait === a.total ? ' fini' : ''}`} style={{ marginTop: 12 }}>
            <i style={{ width: `${a.pct}%` }} />
          </div>
        </div>
        {tuileLien}
        <div className="tuile-chiffre">
          {m.statut === 'termine' ? (
            <>
              <div className="valeur">{m.termine_le ? dateFr(m.termine_le) : '—'}</div>
              <div className="label">Terminé le</div>
              <div className="petit">
                {m.pages.filter((p) => p.publiee_le).length} pages publiées
              </div>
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
              <div className="petit">Aucune étape clé à venir</div>
            </>
          )}
        </div>
      </div>
      <nav className="onglets controle" aria-label="Pages du projet" style={{ alignSelf: 'flex-start' }}>
        <Link href={base} aria-current={!page && !surPlanning ? 'true' : undefined} scroll={false}>
          Brief
        </Link>
        {m.pages.map((p) => (
          <Link
            key={p.id}
            href={`${base}?page=${p.id}`}
            aria-current={page?.id === p.id ? 'true' : undefined}
            className={p.suivi === 'annulee' ? 'sv-onglet-annule' : p.suivi === 'reattribuee' ? 'sv-onglet-parti' : undefined}
            scroll={false}
          >
            {p.titre}
          </Link>
        ))}
        <Link href={`${base}?page=planning`} aria-current={surPlanning ? 'true' : undefined} scroll={false}>
          Planning
        </Link>
      </nav>

      {page ? <OngletPage m={m} page={page} jour={jour} base={base} sp={sp} /> : surPlanning ? <OngletPlanning m={m} jour={jour} base={base} sp={sp} /> : <OngletBrief m={m} jour={jour} base={base} />}
    </>
  )
}

const titreDe = (m: MissionComplete, t: Tache) => (t.page_id ? (m.pages.find((p) => p.id === t.page_id)?.titre ?? 'Brief') : 'Brief')

// Le bouton « Publier » (ou rien, une fois publié) : le client voit alors la page dans son espace.
function Publier({ m, page }: { m: MissionComplete; page?: PageMission }) {
  return (
    <form action={publier}>
      <input type="hidden" name="mission_id" value={m.id} />
      {page && <input type="hidden" name="page_id" value={page.id} />}
      <button type="submit" className={classeBouton('principal', 'petit')}>
        <Icone nom="envoi" taille={16} />
        Publier
      </button>
    </form>
  )
}

// ---------- Brief ----------

async function OngletBrief({ m, jour, base }: { m: MissionComplete; jour: string; base: string }) {
  const bloquees = m.taches.filter((t) => bloque(t, jour)).sort(parDate)
  const pageAds = m.pages.find((p) => p.genre === 'ads')
  const objectifs = m.budget_id || m.objectifs.length ? await ObjectifsResultats({ m, lien: `${base}/objectifs`, lienPlan: pageAds ? `${base}?page=${pageAds.id}` : null }) : null
  const droite: ReactNode[] = []
  if (objectifs) droite.push(<div key="objectifs">{objectifs}</div>)
  if (bloquees.length)
    droite.push(
      <CarteListe key="bloque" titre="Ce qui bloque" compte={`${bloquees.length} ${bloquees.length > 1 ? 'tâches' : 'tâche'}`}>
        <ul className="pj-liste">
          {bloquees.map((t) => (
            <LigneBloque key={t.id} t={t} jour={jour} href={`${base}/tache?id=${t.id}`} page={titreDe(m, t)} />
          ))}
        </ul>
      </CarteListe>,
    )
  const carteBrief = (
    <section className="pile">
      <div className="ligne entre">
        <div className="ligne" style={{ gap: 10 }}>
          <h2>Brief</h2>
          {m.brief_publie_le ? (
            <Pastille genre="ok" icone="coche">
              Publié
            </Pastille>
          ) : (
            <Pastille genre="discret" icone="crayon">
              Brouillon
            </Pastille>
          )}
        </div>
        <div className="ligne" style={{ gap: 12 }}>
          {!m.brief_publie_le && <Publier m={m} />}
          <Link className="lien-rouge" href={`${base}/brief`} scroll={false}>
            Modifier
          </Link>
        </div>
      </div>
      <DefinitionsBrief brief={m.brief} champs={ChampsBrief} />
      {!m.budget_id && !m.objectifs.length && (
        <Link className="lien-rouge" href={`${base}/objectifs`} scroll={false} style={{ alignSelf: 'flex-start' }}>
          Ajouter des objectifs chiffrés
        </Link>
      )}
    </section>
  )
  return (
    <>
      {droite.length ? (
        <div className="pj-brief-grille">
          {carteBrief}
          <div className="pj-colonne">{droite}</div>
        </div>
      ) : (
        carteBrief
      )}
      <section className="pile">
        <div className="ligne entre">
          <h2>Pages</h2>
          <LienBouton href={`${base}/nouvelle-page`} icone="plus">
            Ajouter une page
          </LienBouton>
        </div>
        {m.pages.length === 0 ? (
          <p className="sous">Aucune page pour l’instant.</p>
        ) : (
          <div className="tableau bloc">
            <table>
              <thead>
                <tr>
                  <th scope="col">Page</th>
                  <th scope="col">Statut</th>
                  <th scope="col">Avancement</th>
                  <th scope="col">Prochaine tâche</th>
                  <th scope="col">Échéance</th>
                </tr>
              </thead>
              <tbody>
                {m.pages.map((p) => {
                  const siennes = m.taches.filter((t) => t.page_id === p.id)
                  const av = avancement(siennes)
                  const suivante = siennes.filter((t) => t.etat !== 'fait').sort(parDate)[0]
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link href={`${base}?page=${p.id}`} className="ligne fort" style={{ gap: 10, color: 'inherit' }} scroll={false}>
                          <span className="pj-ic" style={{ width: 30, height: 30 }}>
                            <Icone nom={iconePage(p.genre)} taille={15} />
                          </span>
                          <span className={p.suivi === 'annulee' ? 'barre' : undefined}>{p.titre}</span>
                        </Link>
                      </td>
                      <td>
                        {p.suivi === 'annulee' ? (
                          <Pastille genre="discret" icone="croix">
                            Annulée
                          </Pastille>
                        ) : p.suivi === 'reattribuee' ? (
                          <Pastille genre="discret" icone="cycle">
                            Réattribuée
                          </Pastille>
                        ) : p.publiee_le ? (
                          <Pastille genre="ok" icone="coche">
                            Publiée
                          </Pastille>
                        ) : (
                          <Pastille genre="discret" icone="crayon">
                            Brouillon
                          </Pastille>
                        )}
                      </td>
                      <td style={{ width: 230 }}>{av.total ? <JaugeProjet fait={av.fait} total={av.total} /> : <span className="sous">Aucune tâche</span>}</td>
                      <td>
                        {suivante ? (
                          <div className="deux-lignes">
                            <span>{suivante.titre}</span>
                            <span className="petit">{dateFr(suivante.date)}</span>
                          </div>
                        ) : (
                          <span className="sous">{av.total ? 'Tout est fait' : '—'}</span>
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{p.echeance ? dateFr(p.echeance) : <span className="sous">{pageReportee(p) ? 'Date ouverte' : '—'}</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}

// ---------- Une page ----------

function EntetePage({ m, page, base, enPlus, journal = [] }: { m: MissionComplete; page: PageMission; base: string; enPlus?: ReactNode; journal?: EntreeJournal[] }) {
  const siennes = m.taches.filter((t) => t.page_id === page.id)
  const av = avancement(siennes)
  const brief = { ...page.brief }
  const reportee = pageReportee(page)
  const suivi = (quoi: string) => `${base}/suivi?quoi=${quoi}&page=${page.id}`
  return (
    <section className="pile">
      <div className="ligne entre">
        <div className="ligne" style={{ gap: 10 }}>
          <span className="pj-ic">
            <Icone nom={iconePage(page.genre)} taille={18} />
          </span>
          <h2 className={page.suivi === 'annulee' ? 'barre' : undefined}>{page.titre}</h2>
          <PastillePage p={page} />
          {page.suivi === 'annulee' && (
            <Pastille genre="discret" icone="croix">
              Annulée
            </Pastille>
          )}
          {reportee && (
            <Pastille genre="attention" icone="horloge">
              {page.echeance ? `Reportée au ${jourMois(page.echeance)}` : 'Reportée, date ouverte'}
            </Pastille>
          )}
        </div>
        <div className="ligne" style={{ gap: 14 }}>
          {av.total > 0 && (
            <div style={{ width: 230 }}>
              <JaugeProjet fait={av.fait} total={av.total} />
            </div>
          )}
          {enPlus}
          {!page.publiee_le && <Publier m={m} page={page} />}
          <Link className="lien-rouge" href={`${base}/brief-page?page=${page.id}`} scroll={false}>
            Modifier
          </Link>
          {!page.suivi && (
            <MenuPage
              choix={[
                { label: 'Reporter la page', href: suivi('reporter'), icone: 'horloge' },
                { label: 'Réattribuer la page', href: suivi('reattribuer'), icone: 'cycle' },
                { label: 'Annuler la page', href: suivi('annuler'), icone: 'croix' },
              ]}
            />
          )}
        </div>
      </div>
      {page.vient_de && (
        <p className="sv-trace">
          Vient de{' '}
          <Link className="lien-rouge" href={`/clients/${m.client_id}/projets/${page.vient_de.mission_id}?page=${page.vient_de.page_id}`} scroll={false}>
            {page.vient_de.nom}
          </Link>
          {page.vient_de.le ? `, depuis le ${jourMois(page.vient_de.le)}` : ''}
        </p>
      )}
      <dl className="coordonnees">
        {ChampsBriefPage.filter(([cle]) => (brief as Record<string, string>)[cle]).map(([cle, label]) => (
          <div key={cle}>
            <dt>{label}</dt>
            <dd style={{ whiteSpace: 'pre-line' }}>{(brief as Record<string, string>)[cle]}</dd>
          </div>
        ))}
        {(page.echeance || reportee) && (
          <div>
            <dt>Échéance</dt>
            <dd>
              {page.echeance ? dateFr(page.echeance) : 'Date ouverte'}
              {reportee && page.echeance_depart && <span className="sv-trace">Prévue au départ le {dateFr(page.echeance_depart)}</span>}
            </dd>
          </div>
        )}
      </dl>
      {!page.brief.objectif && !page.brief.livrables && !page.echeance && <p className="sous">Le brief de cette page n’est pas encore écrit.</p>}
      {journal.length > 0 && (
        <details className="sv-replie">
          <summary>
            Journal de la page<span>{journal.length}</span>
          </summary>
          <ListeJournal entrees={journal} />
        </details>
      )}
    </section>
  )
}

// La trace d'une page partie dans un autre projet : où elle est, depuis quand, et son journal.
function TracePage({ m, page, journal }: { m: MissionComplete; page: PageMission; journal: EntreeJournal[] }) {
  return (
    <>
      <section className="pile">
        <div className="ligne" style={{ gap: 10 }}>
          <span className="pj-ic">
            <Icone nom={iconePage(page.genre)} taille={18} />
          </span>
          <h2>{page.titre}</h2>
          <Pastille genre="discret" icone="cycle">
            Réattribuée
          </Pastille>
        </div>
        {page.vers && (
          <p>
            Cette page est maintenant dans{' '}
            <Link className="lien-rouge" href={`/clients/${m.client_id}/projets/${page.vers.mission_id}?page=${page.vers.page_id}`} scroll={false}>
              {page.vers.nom}
            </Link>
            {page.suivi_le ? ` depuis le ${dateFr(page.suivi_le)}` : ''}, avec ses tâches et son journal.
          </p>
        )}
      </section>
      {journal.length > 0 && (
        <section className="pile">
          <h2>Journal de la page</h2>
          <ListeJournal entrees={journal} />
        </section>
      )}
    </>
  )
}

function SectionTaches({ m, page, jour, base }: { m: MissionComplete; page: PageMission | null; jour: string; base: string }) {
  const siennes = m.taches.filter((t) => t.page_id === (page?.id ?? null))
  const depuis = page?.id ?? ''
  return (
    <CarteListe
      titre="Tâches"
      action={
        <Link className={classeBouton('secondaire', 'petit')} href={`${base}/tache?page=${page?.id ?? ''}&depuis=${depuis}`} scroll={false}>
          <Icone nom="plus" taille={15} />
          Ajouter une tâche
        </Link>
      }
    >
      <ListeTaches taches={siennes} jour={jour} lien={(t) => `${base}/tache?id=${t.id}&depuis=${depuis}`} />
    </CarteListe>
  )
}

function SectionDetails({ page, base, titre = 'Détails' }: { page: PageMission; base: string; titre?: string }) {
  const lienBloc = (genre: string, idBloc?: string) => `${base}/bloc?page=${page.id}&genre=${genre}${idBloc ? `&id=${idBloc}` : ''}`
  return (
    <section className="pile">
      <h2>{titre}</h2>
      <div className="pj-doc">
        <DetailsBlocs blocs={page.blocs} modifier={(b) => lienBloc(b.genre, b.id)} titreSection={titre} />
        {!page.blocs.length && <p className="sous">Rien pour l’instant.</p>}
        <div className="pj-ajout">
          <span className="petit" style={{ alignSelf: 'center' }}>
            Ajouter
          </span>
          {(
            [
              ['texte', 'Texte', 'devis'],
              ['image', 'Image', 'image'],
              ['fichier', 'Fichier', 'trombone'],
              ['lien', 'Lien', 'lien'],
            ] as const
          ).map(([g, label, icone]) => (
            <Link key={g} className={classeBouton('secondaire', 'petit')} href={lienBloc(g)} scroll={false}>
              <Icone nom={icone} taille={15} />
              {label}
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}

async function OngletPage({ m, page, jour, base, sp }: { m: MissionComplete; page: PageMission; jour: string; base: string; sp: Params }) {
  const journal = await lireJournal(page.id)
  const journalPage = journal.filter((e) => !e.element)
  if (page.suivi === 'reattribuee') return <TracePage m={m} page={page} journal={journalPage} />
  const notes = <NotesInternes missionId={m.id} pageId={page.id} notes={page.notes} />
  const taches = <SectionTaches m={m} page={page} jour={jour} base={base} />
  if (page.genre === 'creatives') {
    // Chaque vidéo avec ses pubs, son journal et les adresses de ses fenêtres (suivi : maquette validée le 20/12/2026).
    const pubs = m.budget_id ? await pubsDesElements(m.budget_id, page.videos) : null
    const projet = (missionId: string, pageId: string) => `/clients/${m.client_id}/projets/${missionId}?page=${pageId}`
    const fenetre = (quoi: string, videoId: string) => `${base}/suivi?quoi=${quoi}&page=${page.id}&id=${videoId}`
    // Ses publications (audit du 31/12/2026), et d'où en planifier une : la page Publications du projet.
    const pagesPub = m.pages.filter((p) => p.genre === 'publications' && !p.suivi)
    const envois = (await Promise.all(pagesPub.filter((p) => p.publications.some((x) => x.envoi === 'auto')).map((p) => lireEnvois(p.id)))).flat()
    const publicationsDe = (v: string) =>
      pagesPub
        .flatMap((p) => p.publications.filter((x) => x.contenu?.genre === 'video' && x.contenu.page === page.id && x.contenu.id === v).map((x) => lignePublication(x, undefined, `${base}/publication?page=${p.id}&id=${x.id}&depuis=${page.id}`, envois)))
        .sort(parDatePublication)
    const videos: VideoSuivie[] = page.videos.map((v) => ({
      video: v,
      journal: journal.filter((e) => e.element === v.id),
      pubs: pubs?.get(v.id) ?? [],
      publications: publicationsDe(v.id),
      liens: {
        planifier: pagesPub[0] && !page.suivi ? `${base}/publication?page=${pagesPub[0].id}&contenu=video:${page.id}:${v.id}&depuis=${page.id}` : null,
        modifier: `${base}/video?page=${page.id}&id=${v.id}`,
        lier: m.budget_id ? `${base}/pubs?page=${page.id}&id=${v.id}` : null,
        reporter: fenetre('reporter', v.id),
        reattribuer: fenetre('reattribuer', v.id),
        annuler: fenetre('annuler', v.id),
        vers: v.vers ? projet(v.vers.mission_id, v.vers.page_id) : null,
        vientDe: v.vient_de ? projet(v.vient_de.mission_id, v.vient_de.page_id) : null,
      },
    }))
    return (
      <>
        <EntetePage m={m} page={page} base={base} journal={journalPage} enPlus={page.partage || page.suivi ? null : <BoutonPartage m={m} page={page} />} />
        {page.partage && <LienPartage m={m} page={page} jeton={page.partage} />}
        <section className="pile">
          <div className="ligne entre">
            <h2>Scripts des vidéos</h2>
            <div className="ligne" style={{ gap: 10 }}>
              <span className="pj-compte">{resumeVideos(page.videos)}</span>
              <Link className={classeBouton('secondaire', 'petit')} href={`${base}/video?page=${page.id}`} scroll={false}>
                <Icone nom="plus" taille={15} />
                Ajouter une vidéo
              </Link>
            </div>
          </div>
          {videos.length ? <SuiviVideos videos={videos} missionId={m.id} pageId={page.id} jour={jour} /> : <p className="sous">Aucune vidéo pour l’instant.</p>}
        </section>
        {page.blocs.length > 0 && <SectionDetails page={page} base={base} />}
        <div className="pj-deux">
          {taches}
          {notes}
        </div>
      </>
    )
  }
  if (page.genre === 'design') {
    // Avec le dépôt du designer (un lien, ou des fichiers déjà déposés), le tableau prend toute la largeur : ses colonnes
    // Fichiers et Statut (Valider, Demander une retouche) ne tiennent pas à côté de la charte.
    const avecFichiers = Boolean(page.partage) || page.visuels.some((v) => v.fichiers.length > 0)
    const visuels = (
          <section className="pile">
            <div className="ligne entre">
              <h2>Visuels à faire</h2>
              <div className="ligne" style={{ gap: 10 }}>
                <span className="pj-compte">{resumeVisuels(page.visuels)}</span>
                <Link className={classeBouton('secondaire', 'petit')} href={`${base}/visuel?page=${page.id}`} scroll={false}>
                  <Icone nom="plus" taille={15} />
                  Ajouter
                </Link>
              </div>
            </div>
            <div className="pj-bord">
              <TableVisuels
                visuels={page.visuels}
                modifier={(v) => `${base}/visuel?page=${page.id}&id=${v.id}`}
                lienProjet={(l) => `/clients/${m.client_id}/projets/${l.mission_id}?page=${l.page_id}`}
                pubs={Boolean(m.budget_id)}
                // Le dépôt du designer (maquette validée le 22/12/2026) : ses fichiers, et de quoi les valider.
                fichiers={avecFichiers}
                valider={(v) => <ValiderVisuel m={m} page={page} visuel={v} retouche={`${base}/retouche?page=${page.id}&id=${v.id}`} />}
              />
            </div>
          </section>
    )
    return (
      <>
        <EntetePage m={m} page={page} base={base} journal={journalPage} enPlus={page.partage ? null : <BoutonPartage m={m} page={page} />} />
        {page.partage && <LienPartage m={m} page={page} jeton={page.partage} />}
        {avecFichiers ? (
          <>
            {visuels}
            <SectionDetails page={page} base={base} titre="Charte et formats" />
          </>
        ) : (
          <div className="pj-deux-b">
            {visuels}
            <SectionDetails page={page} base={base} titre="Charte et formats" />
          </div>
        )}
        <div className="pj-deux-b">
          {taches}
          {notes}
        </div>
      </>
    )
  }
  if (page.genre === 'publications') return <PagePublications m={m} page={page} jour={jour} base={base} sp={sp} journal={journalPage} taches={taches} notes={notes} />
  if (page.genre === 'ads') {
    const plan = m.budget_id ? await PlanMediaProjet({ budgetId: m.budget_id, clientId: m.client_id }) : null
    return (
      <>
        <EntetePage m={m} page={page} base={base} journal={journalPage} />
        {plan ?? (
          <section className="pile">
            <h2>Plan média lié</h2>
            <p className="sous">
              Aucun budget Ads relié à ce projet.{' '}
              <Link className="lien-rouge" href={`${base}/modifier?depuis=${page.id}`} scroll={false}>
                Choisir son budget
              </Link>
            </p>
          </section>
        )}
        <div className="pj-deux-b">
          <div className="pj-colonne">
            <SectionDetails page={page} base={base} />
            {notes}
          </div>
          {taches}
        </div>
      </>
    )
  }
  return (
    <>
      <EntetePage m={m} page={page} base={base} journal={journalPage} />
      <div className="pj-deux-b">
        <SectionDetails page={page} base={base} />
        <div className="pj-colonne">
          {taches}
          {notes}
        </div>
      </div>
    </>
  )
}

// ---------- Partager la page Design avec le designer (proposition 3) ----------

// Le lien sans compte d'une page : pour le designer (Design) ou le community manager (Publications).
const pourQui = (page: PageMission) => (page.genre === 'publications' ? 'le community manager' : page.genre === 'creatives' ? 'le monteur' : 'le designer')
function BoutonPartage({ m, page }: { m: MissionComplete; page: PageMission }) {
  return (
    <form action={partagerPage}>
      <input type="hidden" name="mission_id" value={m.id} />
      <input type="hidden" name="page_id" value={page.id} />
      <button type="submit" className={classeBouton('secondaire', 'petit')}>
        <Icone nom="lien" taille={15} />
        Partager avec {pourQui(page)}
      </button>
    </form>
  )
}

async function LienPartage({ m, page, jeton }: { m: MissionComplete; page: PageMission; jeton: string }) {
  const url = `${await origineSite()}/partage/${jeton}`
  return (
    <section className="pile">
      <div className="ligne entre">
        <span className="ligne fort" style={{ gap: 8 }}>
          <Icone nom="lien" taille={17} />
          Lien pour {pourQui(page)}
        </span>
        <form action={partagerPage}>
          <input type="hidden" name="mission_id" value={m.id} />
          <input type="hidden" name="page_id" value={page.id} />
          <input type="hidden" name="retirer" value="1" />
          <button type="submit" className="lien petit">
            Retirer le lien
          </button>
        </form>
      </div>
      <div className="pj-fichier">
        <span className="pj-flex" style={{ overflowWrap: 'anywhere' }}>
          {url}
        </span>
        <Copier texte={url} label="Copier le lien" />
      </div>
    </section>
  )
}

// ---------- Publications (maquette validée le 22/12/2026) ----------

const CATEGORIES: [Categorie, string][] = [
  ['publiee', 'Publiées'],
  ['programmee', 'Programmées'],
  ['prete', 'Prêtes'],
  ['pub', 'Pubs'],
  ['relier', 'À relier'],
  ['sansdate', 'Sans date'],
]

async function PagePublications({ m, page, jour, base, sp, journal, taches, notes }: { m: MissionComplete; page: PageMission; jour: string; base: string; sp: Params; journal: EntreeJournal[]; taches: ReactNode; notes: ReactNode }) {
  const pubs = m.budget_id ? await pubsDatees(m.budget_id).catch(() => []) : []
  // Des envois automatiques programmés (31/12/2026) : le rappel, sept jours avant la fin de la connexion à Meta.
  const connexion = page.publications.some((p) => partSeule(p) && p.statut === 'programmee') ? await lireConnexionMeta().catch(() => null) : null
  const creatives = m.pages.find((p) => p.genre === 'creatives' && !p.suivi)
  // Ce que Rubis a fait de ses envois automatiques (31/12/2026) : « par Rubis, à 18:00 », ou « Échec » et sa raison.
  const envois = page.publications.some((p) => p.envoi === 'auto') ? await lireEnvois(page.id) : []
  const { lignes, aPlanifier } = construirePublications(
    page,
    m.pages,
    pubs,
    jour,
    {
      publication: (id) => `${base}/publication?page=${page.id}&id=${id}`,
      planifier: (c) => `${base}/publication?page=${page.id}&contenu=${c.genre}:${c.page}:${c.id}`,
      contenu: (c) => (c.genre === 'visuel' ? `${base}/visuel?page=${c.page}&id=${c.id}` : `${base}?page=${c.page}`),
      lier: creatives ? `${base}?page=${creatives.id}` : `${base}?page=${page.id}`,
    },
    envois,
  )
  // Calendrier (par défaut) ou liste ; le mois : celui de la prochaine publication, sinon de la dernière.
  const vue = un(sp.vue) === 'liste' ? 'liste' : 'calendrier'
  const datees = lignes.map((l) => l.date).filter((d): d is string => Boolean(d))
  const mois = /^\d{4}-(0[1-9]|1[0-2])$/.test(un(sp.mois)) ? un(sp.mois) : (datees.find((d) => d >= jour) ?? datees[datees.length - 1] ?? jour).slice(0, 7)
  const pf = PLATEFORMES.map(([k]) => k).find((k) => k === un(sp.pf)) ?? ''
  const st = CATEGORIES.map(([k]) => k).find((k) => k === un(sp.st)) ?? ''
  const garde = (l: (typeof lignes)[number]) => (!pf || l.plateformes.includes(pf)) && (!st || l.categorie === st)
  const filtrees = lignes.filter(garde)
  const adresse = (o: { vue?: string; mois?: string; filtres?: boolean }) => {
    const v = o.vue ?? vue
    const q = new URLSearchParams({ page: page.id })
    if (v === 'liste') q.set('vue', 'liste')
    if (v === 'calendrier' && (o.mois ?? un(sp.mois))) q.set('mois', o.mois ?? mois)
    if (o.filtres !== false && pf) q.set('pf', pf)
    if (o.filtres !== false && st) q.set('st', st)
    return `${base}?${q.toString()}`
  }
  return (
    <>
      <EntetePage m={m} page={page} base={base} journal={journal} enPlus={page.partage ? null : <BoutonPartage m={m} page={page} />} />
      {page.partage && <LienPartage m={m} page={page} jeton={page.partage} />}
      {connexion && <RappelConnexionMeta expire={connexion.expire_le} jour={jour} />}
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
            {vue === 'calendrier' ? <MoisPublications mois={mois} lienMois={(x) => adresse({ mois: x })} /> : <span className="pj-compte">{resumePublications(filtrees)}</span>}
          </div>
          <div className="pu-filtres">
            <FiltresPublications adresse={adresse({ filtres: false })} pf={pf} st={st} plateformes={PLATEFORMES.map(([k, l]) => [k, l])} statuts={CATEGORIES} />
            <Link className={classeBouton('principal', 'petit')} href={`${base}/publication?page=${page.id}`} scroll={false}>
              <Icone nom="plus" taille={15} />
              Ajouter une publication
            </Link>
          </div>
        </div>
        {vue === 'calendrier' && <LegendePublications />}
        {vue === 'calendrier' ? <CalendrierPublications lignes={filtrees} mois={mois} jour={jour} /> : <ListePublications lignes={filtrees} envoi />}
      </section>
      {vue === 'calendrier' && <APlanifier lignes={aPlanifier.filter(garde)} />}
      {page.blocs.length > 0 && <SectionDetails page={page} base={base} />}
      <div className="pj-deux">
        {taches}
        {notes}
      </div>
    </>
  )
}

// ---------- Planning du projet ----------

function OngletPlanning({ m, jour, base, sp }: { m: MissionComplete; jour: string; base: string; sp: Params }) {
  const cles = m.taches.filter((t) => t.cle).length
  // Liste (par défaut) ou calendrier d'un mois (?vue=calendrier&mois=AAAA-MM).
  const calendrier = un(sp.vue) === 'calendrier'
  const premiere = m.taches.filter((t) => t.etat !== 'fait').sort(parDate)[0]?.date ?? jour
  const mois = /^\d{4}-(0[1-9]|1[0-2])$/.test(un(sp.mois)) ? un(sp.mois) : (premiere > jour ? premiere : jour).slice(0, 7)
  const segment = (
    <nav className="segment controle pj-segment" aria-label="Affichage du planning">
      <Link href={`${base}?page=planning`} aria-current={calendrier ? undefined : 'true'} scroll={false}>
        Liste
      </Link>
      <Link href={`${base}?page=planning&vue=calendrier`} aria-current={calendrier ? 'true' : undefined} scroll={false}>
        Calendrier
      </Link>
    </nav>
  )
  if (calendrier)
    return (
      <section className="pile">
        <div className="ligne entre">
          <div className="ligne" style={{ gap: 10 }}>
            <span className="pj-ic">
              <Icone nom="planning" taille={18} />
            </span>
            <h2>Planning</h2>
          </div>
          <div className="ligne" style={{ gap: 10 }}>
            {segment}
            <Link className={classeBouton('secondaire', 'petit')} href={`${base}/tache?depuis=planning`} scroll={false}>
              <Icone nom="plus" taille={15} />
              Ajouter une tâche
            </Link>
          </div>
        </div>
        <CalendrierMois taches={m.taches} jour={jour} mois={mois} lien={(t) => `${base}/tache?id=${t.id}&depuis=planning`} lienMois={(x) => `${base}?page=planning&vue=calendrier&mois=${x}`} />
      </section>
    )
  return (
    <CarteListe
      titre={
        <span className="ligne" style={{ gap: 10 }}>
          <span className="pj-ic">
            <Icone nom="planning" taille={18} />
          </span>
          Planning
        </span>
      }
      action={
        <div className="ligne" style={{ gap: 10 }}>
          <span className="pj-compte">
            {m.taches.length} {m.taches.length > 1 ? 'tâches' : 'tâche'}, {cles} {cles > 1 ? 'étapes clés' : 'étape clé'}
          </span>
          {segment}
          <Link className={classeBouton('secondaire', 'petit')} href={`${base}/tache?depuis=planning`} scroll={false}>
            <Icone nom="plus" taille={15} />
            Ajouter une tâche
          </Link>
        </div>
      }
      defile="haut"
    >
      <PlanningMois taches={m.taches} jour={jour} lien={(t) => `${base}/tache?id=${t.id}&depuis=planning`} page={(t) => titreDe(m, t)} />
    </CarteListe>
  )
}
