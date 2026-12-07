'use client'

import { useEffect, useState, useTransition } from 'react'
import { lireBibliotheque, type PageBiblio } from '@/app/(app)/ads/bibliotheque'
import type { ElementBiblio } from '@/lib/meta-medias'
import type { MediaMeta } from '@/lib/types'
import { Icone, classeBouton } from './ui'

const ONGLETS: [('compte' | 'page' | 'instagram'), string][] = [
  ['compte', 'Compte pub'],
  ['page', 'Page Facebook'],
  ['instagram', 'Instagram'],
]
const GENRES: Record<MediaMeta['genre'], string> = { image: 'Image du compte pub', video: 'Vidéo du compte pub', publication: 'Publication Facebook existante', instagram: 'Publication Instagram existante' }

// « Choisir dans Meta » : la bibliothèque du compte pub et les publications de la page et d'Instagram du client,
// comme « Sélectionner des vidéos » et « Utiliser une publication existante » dans le gestionnaire de pubs.
export function BibliothequeMeta({ campagneId, valeur, surChoix }: { campagneId: string; valeur: MediaMeta | null; surChoix: (m: MediaMeta | null) => void }) {
  const [ouvert, setOuvert] = useState(false)
  const [onglet, setOnglet] = useState<'compte' | 'page' | 'instagram'>('compte')
  const [page, setPage] = useState<string | undefined>()
  const [lu, setLu] = useState<{ cle: string; elements: ElementBiblio[]; pages: PageBiblio[]; page: string | null; erreur?: string } | null>(null)
  const [enCours, demarrer] = useTransition()
  const cle = `${onglet}|${page ?? ''}`

  useEffect(() => {
    if (!ouvert || lu?.cle === cle) return
    demarrer(async () => {
      const r = await lireBibliotheque(campagneId, onglet, page)
      setLu({ cle, ...r })
    })
  }, [ouvert, cle, lu?.cle, campagneId, onglet, page])

  useEffect(() => {
    if (!ouvert) return
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(false)
    document.addEventListener('keydown', touche)
    return () => document.removeEventListener('keydown', touche)
  }, [ouvert])

  const pages = lu?.pages ?? []
  return (
    <div className="pile" style={{ gap: 8 }}>
      <input type="hidden" name="meta_media" value={valeur ? JSON.stringify(valeur) : ''} />
      {valeur ? (
        <div className="biblio-choisi">
          {valeur.apercu ? <img src={valeur.apercu} alt="" /> : <span className="biblio-vide"><Icone nom="image" taille={18} /></span>}
          <div className="deux-lignes" style={{ minWidth: 0 }}>
            <span className="fort" style={{ overflowWrap: 'anywhere' }}>{valeur.nom}</span>
            <span className="petit">{GENRES[valeur.genre]}</span>
            <span className="ligne" style={{ gap: 14 }}>
              <button type="button" className="lien petit" onClick={() => setOuvert(true)}>Changer</button>
              <button type="button" className="lien petit" onClick={() => surChoix(null)}>Retirer</button>
            </span>
          </div>
        </div>
      ) : (
        <button type="button" className={classeBouton()} style={{ alignSelf: 'flex-start' }} onClick={() => setOuvert(true)}>
          <Icone nom="image" />
          Choisir dans Meta
        </button>
      )}

      {ouvert && (
        <div className="biblio-fond" onMouseDown={(e) => e.target === e.currentTarget && setOuvert(false)}>
          <div className="verre biblio" role="dialog" aria-modal="true" aria-label="Bibliothèque Meta">
            <div className="ligne entre">
              <div>
                <h2>Choisir dans Meta</h2>
                <p className="sous">Un média du compte pub, ou une publication existante de la page ou d’Instagram (ses réactions restent).</p>
              </div>
              <button type="button" className={classeBouton()} onClick={() => setOuvert(false)} aria-label="Fermer">
                Fermer
              </button>
            </div>
            <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
              {ONGLETS.map(([o, nom]) => (
                <button key={o} type="button" className={classeBouton(o === onglet ? 'principal' : undefined)} onClick={() => setOnglet(o)}>
                  {nom}
                </button>
              ))}
              {onglet !== 'compte' && pages.length > 1 && (
                <select className="choix" style={{ width: 'auto' }} value={lu?.page ?? ''} onChange={(e) => setPage(e.target.value)} aria-label="Page">
                  {pages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nom}
                      {p.instagram ? ` (@${p.instagram})` : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {enCours || lu?.cle !== cle ? (
              <p className="attente">Lecture de Meta…</p>
            ) : lu?.erreur ? (
              <p className="erreur-champ">{lu.erreur}</p>
            ) : lu.elements.length === 0 ? (
              <p className="sous">Rien ici pour l’instant.</p>
            ) : (
              <div className="biblio-grille">
                {lu.elements.map((e) => (
                  <button
                    key={`${e.genre}-${e.id}`}
                    type="button"
                    className={`biblio-element${valeur?.id === e.id ? ' choisi' : ''}`}
                    onClick={() => {
                      surChoix({ genre: e.genre, id: e.id, apercu: e.apercu, nom: e.nom })
                      setOuvert(false)
                    }}
                  >
                    {e.apercu ? <img src={e.apercu} alt="" loading="lazy" /> : <span className="biblio-vide"><Icone nom="image" taille={18} /></span>}
                    <span className="biblio-nom">{e.nom}</span>
                    <span className="biblio-detail">{e.detail}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
