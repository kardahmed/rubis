'use client'

// Les vidéos d'une page Stratégie créatives, de mon côté (maquette validée le 20/12/2026) : chacune avec son état et sa date
// (prévue, publiée, reportée, réattribuée, annulée), la trace sous son titre ; ouverte, trois onglets (son script, ses pubs,
// son journal avec les commentaires) et ses actions : Modifier, Lier ses pubs, Reporter, Réattribuer, Annuler la vidéo.
import Link from 'next/link'
import { useActionState, useState } from 'react'
import { commenterVideo } from '@/app/(app)/clients/projets-actions'
import { dateFr, jourDe } from '@/lib/calculs'
import { jourMois, libelleStatutVideo, publieeApresReport, videoReportee, type EntreeJournal, type StatutVideo, type Video } from '@/lib/missions'
import { Pastille } from './pastilles'
import { EtatVideo, PlansVideo, TablePubs, type PubLiee } from './Projets'
import { Icone, Message, classeBouton, type NomIcone } from './ui'

export type VideoSuivie = {
  video: Video
  journal: EntreeJournal[]
  pubs: PubLiee[]
  liens: { modifier: string; lier: string | null; reporter: string; reattribuer: string; annuler: string; vers: string | null; vientDe: string | null }
}
type Onglet = 'script' | 'pubs' | 'journal'

const pluriel = (n: number, mot: string) => `${n} ${n > 1 ? `${mot}s` : mot}`
const statutEnMots = (s: string) => libelleStatutVideo((['script', 'prete', 'publiee'] as StatutVideo[]).find((x) => x === s) ?? 'script')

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

function Changement({ avant, apres }: { avant: string; apres: string }) {
  return (
    <ul className="changements">
      <li>
        <span className="valeurs">
          {avant && (
            <span className="barre">
              <span className="hors-ecran">avant : </span>
              {avant}
            </span>
          )}
          {avant && apres && <span aria-hidden="true">→</span>}
          {apres && (
            <span className="fort">
              <span className="hors-ecran">{avant ? 'après : ' : ''}</span>
              {apres}
            </span>
          )}
        </span>
      </li>
    </ul>
  )
}

const Citation = ({ texte }: { texte: string }) => (texte ? <blockquote className="citation">« {texte} »</blockquote> : null)

function Entree({ e }: { e: EntreeJournal }) {
  const titre = {
    ajout: `Ajoutée, ${statutEnMots(e.apres).toLowerCase()}`,
    statut: statutEnMots(e.apres),
    date: 'Date prévue changée',
    report: 'Reportée',
    reattribution: `Réattribuée vers ${e.apres}`,
    arrivee: `Réattribuée depuis ${e.avant}`,
    annulation: 'Annulée',
    commentaire: 'Commentaire',
  }[e.quoi]
  return (
    <>
      <span className="fort">{titre}</span>
      {(e.quoi === 'date' || e.quoi === 'report') && <Changement avant={dateFr(e.avant)} apres={dateFr(e.apres)} />}
      {e.quoi !== 'ajout' && e.quoi !== 'statut' && e.quoi !== 'date' && <Citation texte={e.texte} />}
    </>
  )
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
        <div className="sv-defile">
          <ol className="historique">
            {attente && (
              <li className="attente">
                <span className="point" aria-hidden="true" />
                <div className="pile" style={{ gap: 4, minWidth: 0 }}>
                  <span className="petit chiffres">{dateFr(attente)}</span>
                  <span className="fort titre-attente">Publication prévue</span>
                </div>
              </li>
            )}
            {entrees.map((e) => (
              <li key={e.id}>
                <span className="point" aria-hidden="true" />
                <div className="pile" style={{ gap: 4, minWidth: 0 }}>
                  <span className="petit chiffres">{dateFr(jourDe(e.le))}</span>
                  <Entree e={e} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <p className="sous">Rien dans le journal pour l’instant.</p>
      )}
    </>
  )
}

function Actions({ v, liens }: { v: Video; liens: VideoSuivie['liens'] }) {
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
      {!v.suivi && liens.lier && bouton(liens.lier, 'megaphone', 'Lier ses pubs')}
      {aSuivre && bouton(liens.reporter, 'horloge', 'Reporter')}
      {aSuivre && bouton(liens.reattribuer, 'cycle', 'Réattribuer')}
      {aSuivre && bouton(liens.annuler, 'croix', 'Annuler la vidéo')}
    </div>
  )
}

export function SuiviVideos({ videos, missionId, pageId, jour }: { videos: VideoSuivie[]; missionId: string; pageId: string; jour: string }) {
  const [ouvertes, setOuvertes] = useState<Set<string>>(() => new Set(videos.slice(0, 1).map((x) => x.video.id)))
  const [onglets, setOnglets] = useState<Record<string, Onglet>>({})
  return (
    <div className="pj-videos">
      {videos.map(({ video: v, journal, pubs, liens }, i) => {
        const onglet = onglets[v.id] ?? 'script'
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
              <span className="pj-chevron">
                <Icone nom="droite" taille={16} />
              </span>
            </summary>
            <div className="pj-script">
              <div className="onglets controle sv-onglets" role="tablist" aria-label={`Vidéo ${i + 1}`}>
                {(
                  [
                    ['script', 'Script', null],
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
              {onglet === 'pubs' && <TablePubs pubs={pubs} />}
              {onglet === 'journal' && <Journal v={v} entrees={journal} jour={jour} missionId={missionId} pageId={pageId} />}
              <Actions v={v} liens={liens} />
            </div>
          </details>
        )
      })}
    </div>
  )
}
