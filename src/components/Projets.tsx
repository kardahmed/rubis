// Les morceaux des projets des clients (maquettes validées le 18/12/2026) : jauges, lignes de tâches, cartes, détails d'une
// page, scripts des vidéos, visuels, planning. Rien ici ne s'enregistre : les fenêtres le font (FormsMissions).
import Link from 'next/link'
import type { ReactNode } from 'react'
import { dateFr, joursEntre } from '@/lib/calculs'
import {
  BRIEF_CHAMPS,
  BRIEF_PAGE_CHAMPS,
  ICONE_PAGE,
  avancementProjet,
  decouper,
  enAttente,
  etiquette,
  formatDuFichier,
  jourCourt,
  jourMois,
  libelleStatutVideo,
  nomMois as nomMoisDe,
  libelleStatutVisuel,
  lienSur,
  nomStatut,
  planEcrit,
  parDate,
  parMois,
  type Bloc,
  type BriefMission,
  type BriefPage,
  type Mission,
  type PageMission,
  type Tache,
  type Video,
  type LienProjet,
  type FichierDrive,
  type Visuel,
  videoReportee,
  visuelReporte,
} from '@/lib/missions'
import { Pastille } from './pastilles'
import { Icone, classeBouton } from './ui'

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`

// ---------- Petits morceaux ----------

export function JaugeProjet({ fait, total, sansCompte, mot = 'tâche' }: { fait: number; total: number; sansCompte?: boolean; mot?: string }) {
  const pct = total ? Math.round((100 * fait) / total) : 0
  return (
    <div className="pj-jauge">
      <div className="haut">
        <span className="fort">{pct}&nbsp;%</span>
        <span className="petit">{sansCompte ? 'Avancement' : `${fait} sur ${pluriel(total, mot)}`}</span>
      </div>
      <div className={`rythme-jauge${total && fait === total ? ' fini' : ''}`}>
        <i style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export const DateTache = ({ iso }: { iso: string }) => (
  <span className="pj-date">
    <b>{jourMois(iso)}</b>
    <span>{jourCourt(iso)}</span>
  </span>
)

export function PastilleTache({ t, jour }: { t: Pick<Tache, 'etat' | 'date'>; jour: string }) {
  const e = etiquette(t, jour)
  return (
    <Pastille genre={e.genre} icone={e.icone}>
      {e.label}
    </Pastille>
  )
}

export const MarqueCle = () => (
  <span className="pj-cle">
    <Icone nom="oeil" taille={13} />
    Étape clé
  </span>
)

export const MarqueClient = () => (
  <span className="pj-resp">
    <Icone nom="personne" taille={13} />
    Client
  </span>
)

export function PastilleStatut({ m }: { m: Pick<Mission, 'statut'> }) {
  return m.statut === 'termine' ? (
    <Pastille genre="ok" icone="coche">
      Terminé
    </Pastille>
  ) : (
    <Pastille genre="neutre" icone="demi">
      En cours
    </Pastille>
  )
}

export function PastillePage({ p }: { p: Pick<PageMission, 'publiee_le'> }) {
  return p.publiee_le ? (
    <Pastille genre="ok" icone="coche">
      Publiée le {dateFr(p.publiee_le)}
    </Pastille>
  ) : (
    <Pastille genre="discret" icone="crayon">
      Brouillon
    </Pastille>
  )
}

// Où est une tâche : sa page (ou le brief), et le projet quand la liste en mêle plusieurs.
export function Chemin({ page, projet }: { page: string; projet?: string }) {
  if (!projet) return <span className="petit">{page}</span>
  return (
    <span className="petit pj-chemin">
      {projet}
      <Icone nom="droite" taille={12} />
      {page}
    </span>
  )
}

// ---------- Lignes de tâches ----------

// Une tâche : sa date, son titre, où elle est, qui la fait et son état. Toute la ligne ouvre la tâche.
export function LigneTache({ t, jour, href, page, projet }: { t: Tache; jour: string; href: string; page?: string; projet?: string }) {
  const sous = page !== undefined ? <Chemin page={page} projet={projet} /> : null
  return (
    <li className="pj-lien-ligne">
      <Link href={href} scroll={false}>
        <DateTache iso={t.date} />
        <div className="deux-lignes pj-flex">
          <span className="fort">{t.titre}</span>
          {(sous || t.cle) && (
            <span className="ligne" style={{ gap: 10 }}>
              {sous}
              {t.cle && <MarqueCle />}
            </span>
          )}
        </div>
        {t.responsable === 'client' && <MarqueClient />}
        <PastilleTache t={t} jour={jour} />
      </Link>
    </li>
  )
}

// Une tâche qui bloque : elle attend le client, ou elle est en retard.
export function LigneBloque({ t, jour, href, page, projet }: { t: Tache; jour: string; href: string; page: string; projet?: string }) {
  const attente = enAttente(t)
  const jours = joursEntre(t.date, jour)
  const sous = attente ? (jours > 0 ? `depuis ${pluriel(jours, 'jour')}` : `pour le ${jourMois(t.date)}`) : `de ${pluriel(jours, 'jour')}`
  return (
    <li className="pj-lien-ligne">
      <Link href={href} scroll={false}>
        <span className={`pj-ic ${attente ? 'attention' : 'alerte'}`}>
          <Icone nom={attente ? 'horloge' : 'alerte'} taille={17} />
        </span>
        <div className="deux-lignes pj-flex">
          <span className="fort">{t.titre}</span>
          <Chemin page={page} projet={projet} />
        </div>
        <div className="pj-droite">
          {attente ? (
            <Pastille genre="attention" icone="horloge">
              En attente du client
            </Pastille>
          ) : (
            <Pastille genre="alerte" icone="alerte">
              En retard
            </Pastille>
          )}
          <span className="petit">{sous}</span>
        </div>
      </Link>
    </li>
  )
}

// Une liste de tâches : les ouvertes d'abord ; les faites se déplient en bas.
export function ListeTaches({ taches, jour, lien, page, projet }: { taches: Tache[]; jour: string; lien: (t: Tache) => string; page?: (t: Tache) => string; projet?: (t: Tache) => string }) {
  const ouvertes = taches.filter((t) => t.etat !== 'fait').sort(parDate)
  const faites = taches.filter((t) => t.etat === 'fait').sort(parDate)
  const ligne = (t: Tache) => <LigneTache key={t.id} t={t} jour={jour} href={lien(t)} page={page?.(t)} projet={projet?.(t)} />
  if (!taches.length) return <p className="sous" style={{ padding: '14px 24px' }}>Aucune tâche pour l’instant.</p>
  return (
    <>
      <ul className="pj-liste">{(ouvertes.length ? ouvertes : faites).map(ligne)}</ul>
      {ouvertes.length > 0 && faites.length > 0 && (
        <details className="pj-repli">
          <summary>{faites.length === 1 ? 'Afficher la tâche faite' : `Afficher les ${faites.length} tâches faites`}</summary>
          <ul className="pj-liste">{faites.map(ligne)}</ul>
        </details>
      )}
    </>
  )
}

// Une carte avec son titre, un compte à droite, et sa liste bord à bord.
export function CarteListe({ titre, compte, action, defile, children }: { titre: ReactNode; compte?: string; action?: ReactNode; defile?: boolean | 'haut'; children: ReactNode }) {
  return (
    <section className="pile">
      <div className="ligne entre">
        <h2>{titre}</h2>
        {action ?? (compte ? <span className="pj-compte">{compte}</span> : null)}
      </div>
      <div className={`pj-bord${defile ? ` pj-defile${defile === 'haut' ? ' haut' : ''}` : ''}`}>{children}</div>
    </section>
  )
}

// ---------- Cartes des projets ----------

export function CarteProjet({ m, href, pages, taches, jour, badge }: { m: Mission; href: string; pages: PageMission[]; taches: Tache[]; jour: string; badge?: ReactNode }) {
  // Tout compte (31/12/2026) : les tâches faites, les vidéos publiées et les visuels livrés.
  const a = avancementProjet(taches, pages)
  const bloquees = taches.filter((t) => t.etat === 'attente' || (t.etat !== 'fait' && t.date < jour)).length
  return (
    <Link className="carte pj-carte" href={href}>
      <div className="ligne entre">
        <span className="pj-ic">
          <Icone nom="dossier" taille={18} />
        </span>
        <PastilleStatut m={m} />
      </div>
      <div className="deux-lignes">
        <span className="pj-titre">{m.nom}</span>
        <span className="petit">
          {dateFr(m.debut)}
          {m.fin ? ` au ${dateFr(m.fin)}` : ''}
        </span>
      </div>
      <JaugeProjet fait={a.fait} total={a.total} mot="élément" />
      {/* Sans les traces des pages parties dans un autre projet. */}
      <span className="petit">{pages.some((p) => p.suivi !== 'reattribuee') ? pages.filter((p) => p.suivi !== 'reattribuee').map((p) => p.titre).join(', ') : 'Aucune page'}</span>
      <div className="ligne entre pj-pied">
        <span />
        {badge ??
          (bloquees > 0 && m.statut !== 'termine' ? (
            <Pastille genre="attention" icone="horloge">
              {bloquees} à débloquer
            </Pastille>
          ) : null)}
      </div>
    </Link>
  )
}

// ---------- Brief ----------

export function DefinitionsBrief({ brief, champs }: { brief: BriefMission | BriefPage; champs: [string, string][] }) {
  const remplis = champs.filter(([cle]) => (brief as Record<string, string>)[cle])
  if (!remplis.length) return <p className="sous">Rien d’écrit pour l’instant.</p>
  return (
    <dl className="coordonnees">
      {remplis.map(([cle, label]) => (
        <div key={cle}>
          <dt>{label}</dt>
          <dd style={{ whiteSpace: 'pre-line' }}>{(brief as Record<string, string>)[cle]}</dd>
        </div>
      ))}
    </dl>
  )
}
export const ChampsBrief = BRIEF_CHAMPS as [string, string][]
export const ChampsBriefPage = BRIEF_PAGE_CHAMPS as [string, string][]

// ---------- Détails d'une page ----------

function Texte({ texte }: { texte: string }) {
  return (
    <>
      {decouper(texte).map((m, i) =>
        m.genre === 'paragraphe' ? (
          <p key={i}>{m.texte}</p>
        ) : m.genre === 'puces' ? (
          <ul key={i}>
            {m.lignes.map((l, j) => (
              <li key={j}>{l}</li>
            ))}
          </ul>
        ) : (
          <ul key={i} className="pj-etapes">
            {m.etapes.map((e, j) => (
              <li key={j}>
                <span className="pj-etape">{j + 1}</span>
                <div className="deux-lignes pj-flex">
                  <span className="fort">{e.titre}</span>
                  {e.texte && (
                    <span className="petit" style={{ fontSize: 14 }}>
                      {e.texte}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ),
      )}
    </>
  )
}

// Le nom d'un fichier ou d'un lien : son titre, sinon l'adresse sans « https:// ».
const nomDe = (b: Pick<Bloc, 'titre' | 'url'>) => b.titre || b.url.replace(/^https:\/\//, '').slice(0, 60)

// « titreSection » : le titre de la carte ; un bloc qui porte le même titre ne le répète pas.
export function DetailsBlocs({ blocs, modifier, titreSection }: { blocs: Bloc[]; modifier?: (b: Bloc) => string; titreSection?: string }) {
  if (!blocs.length) return null
  return (
    <>
      {blocs.map((b) => {
        const lien = modifier ? (
          <Link className="modifier" href={modifier(b)} scroll={false}>
            Modifier
          </Link>
        ) : null
        const url = lienSur(b.url)
        const titre = b.titre && b.titre.trim().toLowerCase() !== (titreSection ?? '').trim().toLowerCase() ? b.titre : ''
        if (b.genre === 'texte')
          return (
            <div key={b.id} className="pj-bloc">
              {(titre || lien) && (
                <div className="pj-bloc-tete">
                  {titre ? <h3>{titre}</h3> : <span />}
                  {lien}
                </div>
              )}
              <Texte texte={b.texte} />
            </div>
          )
        if (b.genre === 'image' && url)
          return (
            <div key={b.id} className="pj-bloc">
              <div className="pj-bloc-tete">
                {b.titre ? <h3>{b.titre}</h3> : <span />}
                {lien}
              </div>
              {/* Une image collée par son adresse : elle s'affiche telle quelle, depuis là où elle est. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={b.titre || 'Image'} loading="lazy" referrerPolicy="no-referrer" />
            </div>
          )
        return (
          <div key={b.id} className="pj-bloc-tete">
            {url ? (
              <a className="pj-lien" href={url} target="_blank" rel="noopener noreferrer">
                <Icone nom={b.genre === 'fichier' ? 'trombone' : 'lien'} taille={15} />
                {nomDe(b)}
              </a>
            ) : (
              <span className="sous">{nomDe(b)}</span>
            )}
            {lien}
          </div>
        )
      })}
    </>
  )
}

// ---------- Stratégie créatives : les scripts ----------

// « genre » et « vignette » : l'apparence de la pub lue chez Meta (vide quand on ne la connaît pas).
export type PubLiee = { id: string; nom: string; campagne: string; depense: string; resultats: string; cout: string; genre?: 'video' | 'image' | ''; vignette?: string }

// Le script d'une vidéo, plan par plan, avec son appel à l'action et sa musique.
export function PlansVideo({ v }: { v: Video }) {
  // Des temps sans rien d'écrit à côté ne font pas un script.
  const ecrit = v.plans.some(planEcrit)
  if (!ecrit && !v.cta && !v.musique) return <p className="sous">Pas encore de script.</p>
  return (
    <>
      {ecrit && (
        <table className="pj-plans">
          <thead>
            <tr>
              <th style={{ width: 90 }}>Temps</th>
              <th>À l’image</th>
              <th>Voix off et texte</th>
            </tr>
          </thead>
          <tbody>
            {v.plans.map((p, j) => (
              <tr key={j}>
                <td className="fort">{p.temps}</td>
                <td>{p.image}</td>
                <td>{p.voix}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {(v.cta || v.musique) && (
        <dl className="coordonnees">
          {v.cta && (
            <div>
              <dt>Appel à l’action</dt>
              <dd>{v.cta}</dd>
            </div>
          )}
          {v.musique && (
            <div>
              <dt>Musique</dt>
              <dd>{v.musique}</dd>
            </div>
          )}
        </dl>
      )}
    </>
  )
}

// Les pubs qui diffusent une vidéo ou un visuel, avec leurs chiffres. En compact (fenêtre d'un visuel, maquette validée le
// 22/12/2026), la campagne passe sous le nom de la pub.
export function TablePubs({ pubs, compact = false }: { pubs: PubLiee[]; compact?: boolean }) {
  if (!pubs.length) return <p className="sous">Aucune pub liée.</p>
  if (compact)
    return (
      <table className="pj-plans pj-pubs-t">
        <thead>
          <tr>
            <th style={{ width: '46%' }}>Pub</th>
            <th className="num">Dépensé</th>
            <th className="num">Résultats</th>
            <th className="num">Coût par résultat</th>
          </tr>
        </thead>
        <tbody>
          {pubs.map((p) => (
            <tr key={p.id}>
              <td>
                <span className="deux-lignes">
                  <span className="fort">{p.nom}</span>
                  <span className="petit pj-camp">{p.campagne}</span>
                </span>
              </td>
              <td className="num">{p.depense}</td>
              <td className="num">{p.resultats}</td>
              <td className="num">{p.cout}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  return (
    <table className="pj-plans">
      <thead>
        <tr>
          <th>Pub</th>
          <th>Campagne</th>
          <th className="num">Dépensé</th>
          <th className="num">Résultats</th>
          <th className="num">Coût par résultat</th>
        </tr>
      </thead>
      <tbody>
        {pubs.map((p) => (
          <tr key={p.id}>
            <td className="fort">{p.nom}</td>
            <td>{p.campagne}</td>
            <td className="num">{p.depense}</td>
            <td className="num">{p.resultats}</td>
            <td className="num">{p.cout}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// Les pubs liées d'un visuel, dans sa fenêtre, avec le bouton pour les choisir.
export function SectionPubsLiees({ pubs, lier }: { pubs: PubLiee[]; lier: string }) {
  return (
    <section className="pile" style={{ gap: 10 }}>
      <div className="ligne entre">
        <h2 className="ligne" style={{ gap: 8, fontSize: 17 }}>
          Pubs liées
          <span className="pj-compte">{pubs.length}</span>
        </h2>
        <Link className={classeBouton('secondaire', 'petit')} href={lier} scroll={false}>
          <Icone nom="megaphone" taille={15} />
          Lier ses pubs
        </Link>
      </div>
      <TablePubs pubs={pubs} compact />
    </section>
  )
}

// L'état d'une vidéo et sa date (maquette validée le 20/12/2026) : annulée, réattribuée, publiée le…, reportée au… (de mon
// côté ; le client ne voit que la nouvelle date), ou prévue le… avec son statut.
export function EtatVideo({ v, client }: { v: Video; client?: boolean }) {
  if (v.suivi === 'annulee')
    return (
      <Pastille genre="discret" icone="croix">
        Annulée
      </Pastille>
    )
  if (v.suivi === 'reattribuee')
    return (
      <Pastille genre="discret" icone="cycle">
        Réattribuée
      </Pastille>
    )
  if (v.statut === 'publiee')
    return (
      <Pastille genre="ok" icone="coche">
        {v.publiee_le ? `Publiée le ${jourMois(v.publiee_le)}` : libelleStatutVideo(v.statut)}
      </Pastille>
    )
  const statut = (
    <Pastille genre="discret" icone={v.statut === 'prete' ? 'coche' : 'crayon'}>
      {libelleStatutVideo(v.statut)}
    </Pastille>
  )
  if (!client && videoReportee(v))
    return (
      <>
        <Pastille genre="attention" icone="horloge">
          {v.prevue ? `Reportée au ${jourMois(v.prevue)}` : 'Reportée, date ouverte'}
        </Pastille>
        {statut}
      </>
    )
  if (v.prevue)
    return (
      <>
        <span className="pj-puce-info">Prévue le {jourMois(v.prevue)}</span>
        {statut}
      </>
    )
  return statut
}

// Côté client : les vidéos de la page, chacune avec son état et sa date ; ouverte, son script.
export function ScriptsVideos({ videos }: { videos: Video[] }) {
  if (!videos.length) return <p className="sous">Aucune vidéo pour l’instant.</p>
  return (
    <div className="pj-videos">
      {videos.map((v, i) => (
        <details key={v.id} className={`pj-video${v.suivi === 'annulee' ? ' sv-annulee' : v.suivi === 'reattribuee' ? ' sv-partie' : ''}`} open={i === 0}>
          <summary>
            <span className="pj-etape">{i + 1}</span>
            <span className="sv-nom">
              <span className={v.suivi === 'annulee' ? 'fort barre' : 'fort'}>{v.titre}</span>
              {v.suivi === 'reattribuee' && v.vers && <span className="sv-trace">Dans le projet {v.vers.nom}</span>}
            </span>
            {v.format && <span className="pj-puce-info">{v.format}</span>}
            {v.duree && <span className="pj-puce-info">{v.duree}&nbsp;s</span>}
            {v.objectif && (
              <Pastille genre="neutre" icone="megaphone">
                {v.objectif}
              </Pastille>
            )}
            <EtatVideo v={v} client />
            <span className="pj-chevron">
              <Icone nom="droite" taille={16} />
            </span>
          </summary>
          <div className="pj-script">
            <PlansVideo v={v} />
          </div>
        </details>
      ))}
    </div>
  )
}

// ---------- Design : les visuels à faire ----------

export function PastilleVisuel({ v }: { v: Pick<Visuel, 'statut'> }) {
  if (v.statut === 'livre')
    return (
      <Pastille genre="ok" icone="coche">
        {libelleStatutVisuel(v.statut)}
      </Pastille>
    )
  if (v.statut === 'retouche')
    return (
      <Pastille genre="attention" icone="crayon">
        {libelleStatutVisuel(v.statut)}
      </Pastille>
    )
  if (v.statut === 'attente' || v.statut === 'avalider')
    return (
      <Pastille genre="attention" icone="horloge">
        {libelleStatutVisuel(v.statut)}
      </Pastille>
    )
  return (
    <Pastille genre="discret" icone="horloge">
      {libelleStatutVisuel(v.statut)}
    </Pastille>
  )
}

// L'état d'un visuel (maquette validée le 20/12/2026) : annulé, réattribué, reporté au… (de mon côté), ou son statut.
export function EtatVisuel({ v, proprio }: { v: Visuel; proprio?: boolean }) {
  if (v.suivi === 'annulee')
    return (
      <Pastille genre="discret" icone="croix">
        Annulé
      </Pastille>
    )
  if (v.suivi === 'reattribuee')
    return (
      <Pastille genre="discret" icone="cycle">
        Réattribué
      </Pastille>
    )
  if (proprio && visuelReporte(v))
    return (
      <div className="ligne" style={{ gap: 6, flexWrap: 'nowrap' }}>
        <Pastille genre="attention" icone="horloge">
          {v.date ? `Reporté au ${jourMois(v.date)}` : 'Reporté, date ouverte'}
        </Pastille>
        <PastilleVisuel v={v} />
      </div>
    )
  return <PastilleVisuel v={v} />
}

// Les fichiers déposés d'un visuel (maquette validée le 22/12/2026) : leurs vignettes à la forme de leur format, leur
// nombre, leurs formats, puis une ligne en plus (« Dans le Drive » de mon côté, la date d'envoi côté designer).
export const formeMini = (f: FichierDrive): [number, number] => {
  const forme = formatDuFichier(f)
  if (forme === 'story') return [22, 39]
  if (forme === 'portrait') return [28, 35]
  if (forme === 'paysage') return [40, 22]
  return [30, 30]
}
export function FichiersVisuel({ fichiers, vignette, children }: { fichiers: FichierDrive[]; vignette: (f: FichierDrive) => string; children?: ReactNode }) {
  const formats = Array.from(new Set(fichiers.map(formatDuFichier).filter(Boolean))).join(', ')
  return (
    <div className="pj-fichiers">
      <span className="pj-minis" aria-hidden="true">
        {fichiers.slice(0, 6).map((f) => {
          const [l, h] = formeMini(f)
          return <i key={f.id} className="pj-mini" style={{ width: l, height: h, backgroundImage: `url("${vignette(f)}")` }} />
        })}
      </span>
      <span className="deux-lignes">
        <span className="fort">{pluriel(fichiers.length, 'fichier')}</span>
        {formats && <span className="petit">{formats.charAt(0).toUpperCase() + formats.slice(1)}</span>}
        {children}
      </span>
    </div>
  )
}

// Les visuels d'une page Design. De mon côté (modifier donné) : la première date d'un visuel reporté, d'où il vient, où il
// est parti, ses pubs liées, ses fichiers déposés et, à valider, de quoi le valider ; côté client et designer : son état et
// sa date seulement.
export function TableVisuels({
  visuels,
  modifier,
  lienProjet,
  pubs = false,
  fichiers = false,
  valider,
}: {
  visuels: Visuel[]
  modifier?: (v: Visuel) => string
  lienProjet?: (l: LienProjet) => string
  pubs?: boolean
  fichiers?: boolean
  valider?: (v: Visuel) => ReactNode
}) {
  if (!visuels.length) return <p className="sous" style={{ padding: '14px 24px' }}>Aucun visuel pour l’instant.</p>
  const proprio = Boolean(modifier)
  const projet = (l: LienProjet) =>
    lienProjet ? (
      <Link className="lien-rouge" href={lienProjet(l)} scroll={false}>
        {l.nom}
      </Link>
    ) : (
      l.nom
    )
  return (
    <div className="tableau bloc pj-defile" style={{ margin: 0 }}>
      <table>
        <thead>
          <tr>
            <th scope="col" style={{ width: 44 }}>
              N°
            </th>
            <th scope="col">Date</th>
            <th scope="col">Format</th>
            <th scope="col">Texte sur le visuel</th>
            {pubs && modifier && <th scope="col">Pubs</th>}
            {fichiers && modifier && <th scope="col">Fichiers</th>}
            <th scope="col">Statut</th>
          </tr>
        </thead>
        <tbody>
          {visuels.map((v, i) => (
            <tr key={v.id} className={v.suivi ? 'sv-ligne-suivie' : undefined}>
              <td>{i + 1}</td>
              <td style={{ whiteSpace: 'nowrap' }}>
                {v.date ? dateFr(v.date) : <span className="sous">{proprio && visuelReporte(v) ? 'Date ouverte' : 'À fixer'}</span>}
                {proprio && visuelReporte(v) && v.date_depart && <span className="sv-trace">Prévu au départ le {jourMois(v.date_depart)}</span>}
              </td>
              <td>{v.format}</td>
              <td>
                <span className={v.suivi === 'annulee' ? 'barre' : undefined}>
                  {modifier ? (
                    <Link href={modifier(v)} scroll={false} style={{ color: 'inherit' }}>
                      « {v.texte} »
                    </Link>
                  ) : (
                    <>« {v.texte} »</>
                  )}
                </span>
                {v.suivi === 'reattribuee' && v.vers && (
                  <span className="sv-trace">
                    {proprio ? 'Dans ' : 'Dans le projet '}
                    {projet(v.vers)}
                    {proprio && v.suivi_le ? ` depuis le ${jourMois(v.suivi_le)}` : ''}
                  </span>
                )}
                {proprio && v.vient_de && (
                  <span className="sv-trace">
                    Vient de {projet(v.vient_de)}
                    {v.vient_de.le ? `, depuis le ${jourMois(v.vient_de.le)}` : ''}
                  </span>
                )}
              </td>
              {pubs && modifier && (
                <td>
                  {v.pubs.length ? (
                    <Link className="pj-puce-info pj-puce-lien" href={modifier(v)} scroll={false}>
                      <Icone nom="megaphone" taille={13} />
                      {pluriel(v.pubs.length, 'pub')}
                    </Link>
                  ) : (
                    <span className="sous">—</span>
                  )}
                </td>
              )}
              {fichiers && modifier && (
                <td>
                  {v.fichiers.length ? (
                    <FichiersVisuel fichiers={v.fichiers} vignette={(f) => `/api/drive/vignette?id=${f.id}`}>
                      {v.fichiers[0].dossier && (
                        <a className="lien-rouge pj-lien-drive" href={`https://drive.google.com/drive/folders/${v.fichiers[0].dossier}`} target="_blank" rel="noreferrer">
                          <Icone nom="dossier" taille={13} />
                          Dans le Drive
                        </a>
                      )}
                    </FichiersVisuel>
                  ) : (
                    <span className="sous">—</span>
                  )}
                </td>
              )}
              <td>
                {valider && v.statut === 'avalider' && !v.suivi ? (
                  <div className="pj-valider">
                    <EtatVisuel v={v} proprio={proprio} />
                    {valider(v)}
                  </div>
                ) : (
                  <EtatVisuel v={v} proprio={proprio} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ---------- Planning : les tâches par mois ----------

export function PlanningMois({ taches, jour, lien, page, projet }: { taches: Tache[]; jour: string; lien?: (t: Tache) => string; page?: (t: Tache) => string; projet?: (t: Tache) => string }) {
  if (!taches.length) return <p className="sous" style={{ padding: '14px 24px' }}>Aucune tâche pour l’instant.</p>
  return (
    <ul className="pj-liste">
      {parMois(taches).flatMap((g) => [
        <li key={g.mois} className="pj-mois">
          {g.mois}
        </li>,
        ...g.taches.map((t) =>
          lien ? (
            <LigneTache key={t.id} t={t} jour={jour} href={lien(t)} page={page?.(t)} projet={projet?.(t)} />
          ) : (
            <li key={t.id}>
              <DateTache iso={t.date} />
              <div className="deux-lignes pj-flex">
                <span className="fort">{t.titre}</span>
                {page && <Chemin page={page(t)} projet={projet?.(t)} />}
              </div>
              <PastilleTache t={t} jour={jour} />
            </li>
          ),
        ),
      ])}
    </ul>
  )
}

export const iconePage = (genre: PageMission['genre'] | 'brief' | 'planning') => ICONE_PAGE[genre]
export const statutMission = nomStatut

// ---------- Planning en calendrier (un mois) ----------

const NOMS_JOURS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.']
const versIso = (d: Date) => d.toISOString().slice(0, 10)
export const moisVoisin = (mois: string, n: number) => {
  const d = new Date(`${mois}-01T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + n)
  return versIso(d).slice(0, 7)
}

// Le mois en semaines du dimanche au samedi ; vendredi et samedi, le week-end en Algérie, en colonnes étroites.
// « initiales » : le client de chaque tâche, quand le planning en mêle plusieurs.
export function CalendrierMois({
  taches,
  jour,
  mois,
  lien,
  initiales,
  lienMois,
}: {
  taches: Tache[]
  jour: string
  mois: string
  lien?: (t: Tache) => string
  initiales?: (t: Tache) => string
  lienMois: (m: string) => string
}) {
  const premier = new Date(`${mois}-01T00:00:00Z`)
  const debut = new Date(premier)
  debut.setUTCDate(premier.getUTCDate() - premier.getUTCDay())
  const dernier = new Date(Date.UTC(premier.getUTCFullYear(), premier.getUTCMonth() + 1, 0))
  const fin = new Date(dernier)
  fin.setUTCDate(dernier.getUTCDate() + (6 - dernier.getUTCDay()))
  const jours: string[] = []
  for (const d = new Date(debut); d <= fin; d.setUTCDate(d.getUTCDate() + 1)) jours.push(versIso(d))
  const parJour = new Map<string, Tache[]>()
  for (const t of [...taches].sort((a, b) => Number(a.etat === 'fait') - Number(b.etat === 'fait') || a.titre.localeCompare(b.titre))) parJour.set(t.date, [...(parJour.get(t.date) ?? []), t])
  const puce = (t: Tache) => {
    const cls = t.etat === 'fait' ? 'fait' : t.etat === 'attente' ? 'attente' : t.date < jour ? 'retard' : ''
    const contenu = (
      <>
        {initiales && <b>{initiales(t)}</b>}
        {t.cle && <Icone nom="oeil" taille={13} />}
        <span className="t">{t.titre}</span>
      </>
    )
    return lien ? (
      <Link key={t.id} className={`pj-puce ${cls}${t.cle ? ' cle' : ''}`} href={lien(t)} scroll={false} title={t.titre}>
        {contenu}
      </Link>
    ) : (
      <span key={t.id} className={`pj-puce ${cls}${t.cle ? ' cle' : ''}`} title={t.titre}>
        {contenu}
      </span>
    )
  }
  return (
    <div className="pile" style={{ gap: 12 }}>
      <div className="ligne" style={{ gap: 8, justifyContent: 'flex-end' }}>
        <Link className="btn controle petit" href={lienMois(jour.slice(0, 7))} scroll={false}>
          Aujourd’hui
        </Link>
        <Link className="btn-icone controle" href={lienMois(moisVoisin(mois, -1))} aria-label="Mois précédent" scroll={false}>
          <Icone nom="gauche" taille={18} />
        </Link>
        <span className="fort" style={{ minWidth: 140, textAlign: 'center', fontSize: 17 }}>
          {nomMoisCalendrier(mois)}
        </span>
        <Link className="btn-icone controle" href={lienMois(moisVoisin(mois, 1))} aria-label="Mois suivant" scroll={false}>
          <Icone nom="droite" taille={18} />
        </Link>
      </div>
      <div className="pj-cal-cadre">
        <div className="pj-cal-tete">
          {NOMS_JOURS.map((j, i) => (
            <div key={j} className={i >= 5 ? 'we' : undefined}>
              {j}
            </div>
          ))}
        </div>
        <div className="pj-cal">
          {jours.map((d) => {
            const liste = parJour.get(d) ?? []
            const semaine = new Date(`${d}T00:00:00Z`).getUTCDay()
            const cls = ['pj-jour', d.slice(0, 7) !== mois ? 'hors' : '', semaine >= 5 ? 'we' : '', d === jour ? 'auj' : ''].filter(Boolean).join(' ')
            return (
              <div key={d} className={cls}>
                <span className="num">{Number(d.slice(8, 10))}</span>
                {liste.slice(0, 3).map(puce)}
                {liste.length > 3 && <span className="pj-plus">+{liste.length - 3} {liste.length > 4 ? 'autres' : 'autre'}</span>}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
const nomMoisCalendrier = (mois: string) => nomMoisDe(`${mois}-01`)
