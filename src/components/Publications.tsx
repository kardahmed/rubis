// La page Publications d'un projet (maquette validée le 22/12/2026) : le calendrier du mois, la liste, et ce qui reste à
// planifier. Rien ici ne s'enregistre : les fenêtres le font (FormsMissions).
import Link from 'next/link'
import type { ReactNode } from 'react'
import { PLATEFORMES, nomMois } from '@/lib/missions'
import type { LignePublication } from '@/lib/publications'
import { moisVoisin } from './Projets'
import { Pastille } from './pastilles'
import { Icone } from './ui'

const NOMS_JOURS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.']
const versIso = (d: Date) => d.toISOString().slice(0, 10)
const sigle = (p: string) => PLATEFORMES.find(([k]) => k === p)?.[2] ?? p
const noms = (l: LignePublication) => l.plateformes.map((p) => PLATEFORMES.find(([k]) => k === p)?.[1] ?? p).join(', ')

export function StatutPublication({ l }: { l: LignePublication }) {
  if (!l.statut.icone) return <span className={`pastille ${l.statut.genre}`}>{l.statut.label}</span>
  return (
    <>
      <Pastille genre={l.statut.genre} icone={l.statut.icone}>
        {l.statut.label}
      </Pastille>
      {/* Ce que Rubis a fait à l'envoi (31/12/2026) : « par Rubis, à 18:00 », ou la raison d'un échec. */}
      {l.statut.trace && <span className="pu-trace">{l.statut.trace}</span>}
    </>
  )
}

export function DiffusionPublication({ l }: { l: LignePublication }) {
  const d = l.diffusion
  if (d.genre === 'aucune') return <span className="sous">—</span>
  if (d.genre === 'organique') return <span className="pj-puce-info">Organique</span>
  return (
    <span className="pj-puce-info">
      <Icone nom="megaphone" taille={13} />
      {d.genre === 'darkpost' ? 'Pub en dark post' : `Pub · ${d.pubs} ${d.pubs > 1 ? 'pubs' : 'pub'}`}
    </span>
  )
}

export function LegendePublications() {
  return (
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
        Pub ou prête
      </span>
      <span>
        <i className="pu-point relier" />
        Contenu à relier
      </span>
    </div>
  )
}

// Une publication dans le calendrier. Sans lien (espace du client) : la même puce, sans clic.
function Puce({ l }: { l: LignePublication }) {
  const pub = l.diffusion.genre === 'pub' || l.diffusion.genre === 'darkpost'
  const titre = l.trace ? `${l.titre} ${l.trace}` : l.titre
  const contenu = (
    <>
      <span className="l1">
        {l.plateformes.map((p) => (
          <span key={p} className="pu-pf">
            {sigle(p)}
          </span>
        ))}
        {pub && <Icone nom="megaphone" taille={12} />}
        <span>{pub ? 'Pub' : l.format || 'Publication'}</span>
      </span>
      <span className="t">{l.titre}</span>
    </>
  )
  return l.lien ? (
    <Link className={`pu-puce ${l.couleur}`} href={l.lien} scroll={false} title={titre}>
      {contenu}
    </Link>
  ) : (
    <span className={`pu-puce ${l.couleur}`} title={titre}>
      {contenu}
    </span>
  )
}

// La navigation du mois : le précédent, le mois, le suivant.
export function MoisPublications({ mois, lienMois }: { mois: string; lienMois: (m: string) => string }) {
  return (
    <div className="pu-mois">
      <Link className="btn-icone controle" href={lienMois(moisVoisin(mois, -1))} aria-label="Mois précédent" scroll={false}>
        <Icone nom="gauche" taille={18} />
      </Link>
      <span>{nomMois(`${mois}-01`)}</span>
      <Link className="btn-icone controle" href={lienMois(moisVoisin(mois, 1))} aria-label="Mois suivant" scroll={false}>
        <Icone nom="droite" taille={18} />
      </Link>
    </div>
  )
}

// Le mois en semaines du dimanche au samedi, comme le planning ; vendredi et samedi en colonnes étroites.
export function CalendrierPublications({ lignes, mois, jour }: { lignes: LignePublication[]; mois: string; jour: string }) {
  const premier = new Date(`${mois}-01T00:00:00Z`)
  const debut = new Date(premier)
  debut.setUTCDate(premier.getUTCDate() - premier.getUTCDay())
  const dernier = new Date(Date.UTC(premier.getUTCFullYear(), premier.getUTCMonth() + 1, 0))
  const fin = new Date(dernier)
  fin.setUTCDate(dernier.getUTCDate() + (6 - dernier.getUTCDay()))
  const jours: string[] = []
  for (const d = new Date(debut); d <= fin; d.setUTCDate(d.getUTCDate() + 1)) jours.push(versIso(d))
  const parJour = new Map<string, LignePublication[]>()
  for (const l of lignes) if (l.date) parJour.set(l.date, [...(parJour.get(l.date) ?? []), l])
  return (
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
              {liste.slice(0, 3).map((l) => (
                <Puce key={l.cle} l={l} />
              ))}
              {liste.length > 3 && (
                <span className="pj-plus">
                  +{liste.length - 3} {liste.length > 4 ? 'autres' : 'autre'}
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// L'envoi d'une publication (maquette validée le 31/12/2026) : automatique, ou à la main avec sa raison ; rien pour une pub.
export function EnvoiPublication({ l }: { l: LignePublication }) {
  if (!l.envoi) return <span className="sous">—</span>
  if (l.envoi === 'auto')
    return (
      <span className="pj-puce-info">
        <Icone nom="envoi" taille={13} />
        Automatique
      </span>
    )
  return (
    <>
      <span className="pj-puce-info">À la main</span>
      {l.raison && <span className="pu-trace">{l.raison}</span>}
    </>
  )
}

// Toutes les publications du projet, dans une boîte qui défile. voirPost (espace du client) : le lien du post publié.
// envoi (de mon côté seulement) : la colonne « Envoi ».
export function ListePublications({ lignes, voirPost, envoi }: { lignes: LignePublication[]; voirPost?: boolean; envoi?: boolean }) {
  if (!lignes.length) return <p className="sous">Aucune publication pour l’instant.</p>
  return (
    <div className="tableau bloc pu-boite" style={{ margin: 0 }}>
      <table>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Contenu</th>
            <th scope="col">Où</th>
            <th scope="col">Format</th>
            <th scope="col">Diffusion</th>
            {envoi && <th scope="col">Envoi</th>}
            <th scope="col">Statut</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.cle}>
              <td style={{ whiteSpace: 'nowrap' }}>
                {l.date ? `${l.date.slice(8, 10)}/${l.date.slice(5, 7)}/${l.date.slice(0, 4)}` : <span className="sous">Sans date</span>}
                {l.heure && <span className="pu-trace">{l.heure}</span>}
              </td>
              <td>
                {l.lien ? (
                  <Link className="fort" href={l.lien} scroll={false} style={{ color: 'inherit' }}>
                    {l.titre}
                  </Link>
                ) : (
                  <span className="fort">{l.titre}</span>
                )}
                {l.trace && <span className="pu-trace">{l.trace}</span>}
              </td>
              <td>{l.plateformes.length ? noms(l) : <span className="sous">—</span>}</td>
              <td>{l.format || <span className="sous">—</span>}</td>
              <td>
                <DiffusionPublication l={l} />
              </td>
              {envoi && (
                <td>
                  <EnvoiPublication l={l} />
                </td>
              )}
              <td>
                {voirPost && l.publication?.lien_post ? (
                  <span className="ligne" style={{ gap: 10, flexWrap: 'wrap' }}>
                    <StatutPublication l={l} />
                    <a className="lien-rouge" href={l.publication.lien_post} target="_blank" rel="noopener noreferrer">
                      Voir la publication
                    </a>
                  </span>
                ) : (
                  <StatutPublication l={l} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Les contenus sans date : des cartes, chacune avec « Planifier ».
export function APlanifier({ lignes, enTete }: { lignes: LignePublication[]; enTete?: ReactNode }) {
  return (
    <section className="pile">
      <div className="ligne entre">
        <h2>À planifier</h2>
        <span className="pj-compte">
          {lignes.length} {lignes.length > 1 ? 'contenus sans date' : 'contenu sans date'}
        </span>
      </div>
      {enTete}
      {lignes.length ? (
        <div className="pu-sans">
          {lignes.map((l) => (
            <div key={l.cle} className="pu-carte">
              <span className="fort">{l.titre}</span>
              {l.trace && <span className="pu-trace">{l.trace}</span>}
              <span className="ligne" style={{ gap: 6, flexWrap: 'wrap' }}>
                <StatutPublication l={l} />
                {l.diffusion.genre !== 'aucune' && <DiffusionPublication l={l} />}
              </span>
              <Link className="lien-rouge" href={l.lien} scroll={false}>
                Planifier
              </Link>
            </div>
          ))}
        </div>
      ) : (
        <p className="sous">Tout est planifié.</p>
      )}
    </section>
  )
}
