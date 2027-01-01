'use client'

// Les vidéos d'une page Stratégie créatives, de mon côté (maquette validée le 20/12/2026) : chacune avec son état et sa date
// (prévue, publiée, reportée, réattribuée, annulée), la trace sous son titre ; ouverte, trois onglets (son script, ses pubs,
// son journal avec les commentaires) et ses actions : Modifier, Lier ses pubs, Reporter, Réattribuer, Annuler la vidéo.
import Link from 'next/link'
import { useActionState, useState } from 'react'
import { commenterVideo, dupliquerVideo } from '@/app/(app)/clients/projets-actions'
import { formatDuFichier, jourMois, nomPlateforme, planEcrit, publieeApresReport, videoReportee, type EntreeJournal, type Video } from '@/lib/missions'
import type { LignePublication } from '@/lib/publications'
import { ListeJournal } from './JournalSuivi'
import { Pastille } from './pastilles'
import { EtatVideo, PlansVideo, TablePubs, type PubLiee } from './Projets'
import { EnvoiPublication, StatutPublication } from './Publications'
import { VideoFinale } from './VideoFinale'
import { Icone, Message, classeBouton, type NomIcone } from './ui'

export type VideoSuivie = {
  video: Video
  journal: EntreeJournal[]
  pubs: PubLiee[]
  // Ses publications, sur les pages Publications du projet (audit du 31/12/2026).
  publications: LignePublication[]
  liens: { planifier: string | null; modifier: string; lier: string | null; reporter: string; reattribuer: string; annuler: string; vers: string | null; vientDe: string | null }
}
type Onglet = 'script' | 'fichier' | 'publications' | 'pubs' | 'journal'

const pluriel = (n: number, mot: string) => `${n} ${n > 1 ? `${mot}s` : mot}`

// Sous le titre : d'où elle vient, où elle est partie, quand elle a été annulée, ou sa première date quand elle a été reportée.
function Trace({ v, liens }: { v: Video; liens: VideoSuivie['liens'] }) {
  if (v.suivi === 'annulee') return <span className="sv-trace">{v.suivi_le ? `Annulée le ${jourMois(v.suivi_le)}` : 'Annulée'}</span>
  if (v.suivi === 'reattribuee' && v.vers)
    return (
      <span className="sv-trace">
        Dans{' '}
        {liens.vers ? (
          <Link className="lien-rouge" href={liens.vers}>
            {v.vers.nom}
          </Link>
        ) : (
          v.vers.nom
        )}
        {v.suivi_le ? ` depuis le ${jourMois(v.suivi_le)}` : ''}
      </span>
    )
  if (v.vient_de)
    return (
      <span className="sv-trace">
        Vient de{' '}
        {liens.vientDe ? (
          <Link className="lien-rouge" href={liens.vientDe}>
            {v.vient_de.nom}
          </Link>
        ) : (
          v.vient_de.nom
        )}
        {v.vient_de.le ? `, depuis le ${jourMois(v.vient_de.le)}` : ''}
      </span>
    )
  if (videoReportee(v) && v.prevue_depart) return <span className="sv-trace">Prévue au départ le {jourMois(v.prevue_depart)}</span>
  if (publieeApresReport(v) && v.prevue_depart)
    return (
      <span className="sv-trace attention">
        <Icone nom="horloge" taille={13} />
        Reportée, prévue au départ le {jourMois(v.prevue_depart)}
      </span>
    )
  return null
}

function Commenter({ missionId, pageId, id }: { missionId: string; pageId: string; id: string }) {
  const [etat, action, enCours] = useActionState(commenterVideo, {})
  return (
    <form action={action} className="pile" style={{ gap: 8 }}>
      <input type="hidden" name="mission_id" value={missionId} />
      <input type="hidden" name="page_id" value={pageId} />
      <input type="hidden" name="id" value={id} />
      <div className="sv-commenter">
        <textarea name="texte" className="saisie basse" rows={2} maxLength={2000} aria-label="Commentaire" placeholder="Ajouter un commentaire" required />
        <button type="submit" className={classeBouton()} disabled={enCours}>
          <Icone nom="plus" taille={16} />
          Ajouter
        </button>
      </div>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
    </form>
  )
}

function Journal({ v, entrees, jour, missionId, pageId }: { v: Video; entrees: EntreeJournal[]; jour: string; missionId: string; pageId: string }) {
  // Pas encore publiée et sa date à venir : la publication prévue, en tête.
  const attente = !v.suivi && v.statut !== 'publiee' && v.prevue && v.prevue >= jour ? v.prevue : null
  return (
    <>
      <Commenter missionId={missionId} pageId={pageId} id={v.id} />
      {attente || entrees.length ? (
        <ListeJournal entrees={entrees} attente={attente ? { date: attente, titre: 'Publication prévue' } : null} />
      ) : (
        <p className="sous">Rien dans le journal pour l’instant.</p>
      )}
    </>
  )
}

// Les publications de la vidéo : quand, où, comment et où elles en sont ; chacune s'ouvre dans sa fenêtre.
function Publications({ lignes, planifier }: { lignes: LignePublication[]; planifier: string | null }) {
  return (
    <>
      {lignes.length ? (
        <div className="pj-defile">
          <table className="pj-plans">
            <thead>
              <tr>
                <th>Date</th>
                <th>Où</th>
                <th>Format</th>
                <th>Envoi</th>
                <th>Statut</th>
                <th aria-label="Ouvrir" />
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.cle}>
                  <td className="fort">
                    {l.date ? jourMois(l.date) : 'Sans date'}
                    {l.heure && <span className="pu-trace">{l.heure}</span>}
                  </td>
                  <td>{l.plateformes.map(nomPlateforme).join(', ') || '—'}</td>
                  <td>{l.format || '—'}</td>
                  <td>
                    <EnvoiPublication l={l} />
                  </td>
                  <td>
                    <StatutPublication l={l} />
                  </td>
                  <td className="num">
                    {l.publication?.lien_post ? (
                      <a className="lien-rouge" href={l.publication.lien_post} target="_blank" rel="noopener noreferrer">
                        Voir
                      </a>
                    ) : (
                      <Link className="lien-rouge" href={l.lien} scroll={false}>
                        Ouvrir
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="sous">Aucune publication pour l’instant.</p>
      )}
      {planifier && (
        <Link className={classeBouton(lignes.length ? 'secondaire' : 'principal', 'petit')} style={{ alignSelf: 'flex-start' }} href={planifier} scroll={false}>
          <Icone nom="calendrier" taille={15} />
          {lignes.length ? 'Ajouter une publication' : 'Planifier la publication'}
        </Link>
      )}
    </>
  )
}

// Sur la ligne de la vidéo : sa publication en échec, sinon la prochaine programmée.
function PuceEnvoi({ lignes }: { lignes: LignePublication[] }) {
  const l = lignes.find((x) => x.statut.genre === 'alerte') ?? lignes.find((x) => x.publication?.statut === 'programmee')
  if (!l) return null
  const echec = l.statut.genre === 'alerte'
  return (
    <Pastille genre={echec ? 'alerte' : 'neutre'} icone={echec ? 'alerte' : 'calendrier'}>
      {echec ? 'Échec de l’envoi' : `Programmée${l.date ? ` le ${jourMois(l.date)}` : ''}${l.heure ? `, ${l.heure}` : ''}`}
    </Pastille>
  )
}

function Actions({ v, liens, missionId, pageId, planifier }: { v: Video; liens: VideoSuivie['liens']; missionId: string; pageId: string; planifier: boolean }) {
  // Partie dans un autre projet : elle se suit là-bas.
  if (v.suivi === 'reattribuee') return null
  const aSuivre = !v.suivi && v.statut !== 'publiee'
  const bouton = (href: string, icone: NomIcone, label: string) => (
    <Link className={classeBouton('secondaire', 'petit')} href={href} scroll={false}>
      <Icone nom={icone} taille={15} />
      {label}
    </Link>
  )
  return (
    <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
      {bouton(liens.modifier, 'crayon', 'Modifier la vidéo')}
      {aSuivre && planifier && liens.planifier && bouton(liens.planifier, 'calendrier', 'Planifier la publication')}
      {!v.suivi && liens.lier && bouton(liens.lier, 'megaphone', 'Lier ses pubs')}
      {aSuivre && bouton(liens.reporter, 'horloge', 'Reporter')}
      {aSuivre && bouton(liens.reattribuer, 'cycle', 'Réattribuer')}
      <form action={dupliquerVideo} style={{ display: 'contents' }}>
        <input type="hidden" name="mission_id" value={missionId} />
        <input type="hidden" name="page_id" value={pageId} />
        <input type="hidden" name="id" value={v.id} />
        <button type="submit" className={classeBouton('secondaire', 'petit')}>
          <Icone nom="copier" taille={15} />
          Dupliquer
        </button>
      </form>
      {aSuivre && bouton(liens.annuler, 'croix', 'Annuler la vidéo')}
    </div>
  )
}

export function SuiviVideos({ videos, missionId, pageId, jour }: { videos: VideoSuivie[]; missionId: string; pageId: string; jour: string }) {
  const [ouvertes, setOuvertes] = useState<Set<string>>(() => new Set(videos.slice(0, 1).map((x) => x.video.id)))
  const [onglets, setOnglets] = useState<Record<string, Onglet>>({})
  return (
    <div className="pj-videos">
      {videos.map(({ video: v, journal, pubs, publications, liens }, i) => {
        const onglet = onglets[v.id] ?? (v.fichier && !v.plans.some(planEcrit) ? 'fichier' : 'script')
        const forme = v.fichier ? formatDuFichier(v.fichier) : ''
        const choisir = (o: Onglet) => setOnglets((x) => ({ ...x, [v.id]: o }))
        return (
          <details
            key={v.id}
            className={`pj-video${v.suivi === 'annulee' ? ' sv-annulee' : v.suivi === 'reattribuee' ? ' sv-partie' : ''}`}
            open={ouvertes.has(v.id)}
            onToggle={(e) => {
              const ouverte = e.currentTarget.open
              setOuvertes((x) => {
                if (ouverte === x.has(v.id)) return x
                const y = new Set(x)
                if (ouverte) y.add(v.id)
                else y.delete(v.id)
                return y
              })
            }}
          >
            <summary>
              <span className="pj-etape">{i + 1}</span>
              {v.fichier && <i className="pj-mini" style={{ width: forme === 'paysage' ? 40 : 22, height: forme === 'paysage' ? 22 : 39, backgroundImage: `url("/api/drive/vignette?id=${v.fichier.id}")` }} aria-hidden="true" />}
              <span className="sv-nom">
                <span className={v.suivi === 'annulee' ? 'fort barre' : 'fort'}>{v.titre}</span>
                <Trace v={v} liens={liens} />
              </span>
              {v.format && <span className="pj-puce-info">{v.format}</span>}
              {v.duree && <span className="pj-puce-info">{v.duree}&nbsp;s</span>}
              {pubs.length > 0 && (
                <span className="pj-puce-info">
                  <Icone nom="megaphone" taille={13} />
                  {pluriel(pubs.length, 'pub')}
                </span>
              )}
              {v.objectif && (
                <Pastille genre="neutre" icone="megaphone">
                  {v.objectif}
                </Pastille>
              )}
              <EtatVideo v={v} />
              {!v.suivi && <PuceEnvoi lignes={publications} />}
              <span className="pj-chevron">
                <Icone nom="droite" taille={16} />
              </span>
            </summary>
            <div className="pj-script">
              <div className="onglets controle sv-onglets" role="tablist" aria-label={`Vidéo ${i + 1}`}>
                {(
                  [
                    ['script', 'Script', null],
                    ['fichier', 'Vidéo finale', null],
                    ['publications', 'Publications', publications.length],
                    ['pubs', 'Pubs liées', pubs.length],
                    ['journal', 'Journal', journal.length],
                  ] as [Onglet, string, number | null][]
                ).map(([o, label, n]) => (
                  <button key={o} type="button" role="tab" aria-selected={onglet === o} onClick={() => choisir(o)}>
                    {label}
                    {n !== null && <span>{n}</span>}
                  </button>
                ))}
              </div>
              {onglet === 'script' && <PlansVideo v={v} />}
              {onglet === 'fichier' && <VideoFinale mission={missionId} page={pageId} video={v.id} fichier={v.fichier} format={v.format} lecteur lecture={Boolean(v.suivi)} />}
              {onglet === 'publications' && <Publications lignes={publications} planifier={v.suivi ? null : liens.planifier} />}
              {onglet === 'pubs' && <TablePubs pubs={pubs} />}
              {onglet === 'journal' && <Journal v={v} entrees={journal} jour={jour} missionId={missionId} pageId={pageId} />}
              <Actions v={v} liens={liens} missionId={missionId} pageId={pageId} planifier={!publications.length && onglet !== 'publications'} />
            </div>
          </details>
        )
      })}
    </div>
  )
}
