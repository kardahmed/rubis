'use client'

import { useEffect, useRef, useState, type Dispatch, type KeyboardEvent as ToucheReact, type PointerEvent as PointeurReact, type ReactNode, type SetStateAction } from 'react'
import { createPortal } from 'react-dom'

// Les morceaux de la fenêtre « Personnaliser les colonnes » (maquettes validées le 15/12/2026), partagés par mon Media buying
// et par l'espace d'un client (17/12/2026) : la fenêtre, une case à cocher, et la liste des colonnes choisies qu'on range.

export const sansAccent = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

export function Fenetre({ titre, fermer, classe, children }: { titre: string; fermer: () => void; classe: string; children: ReactNode }) {
  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && fermer()
    document.addEventListener('keydown', touche)
    const avant = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', touche)
      document.body.style.overflow = avant
    }
  }, [fermer])
  return createPortal(
    <div className="modale-fond" onMouseDown={(e) => e.target === e.currentTarget && fermer()}>
      <div className={`verre dialogue ${classe}`} role="dialog" aria-modal="true" aria-label={titre}>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export function Coche({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="colonne-choix" role="checkbox" aria-checked={on} onClick={onClick}>
      <span className={`buying-case${on ? ' on' : ''}`} aria-hidden="true">
        {on && (
          <svg width="11" height="11" viewBox="0 0 12 12">
            <path d="M2.5 6.2l2.3 2.3 4.7-5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      {children}
    </button>
  )
}

// Les colonnes choisies, dans l'ordre du tableau. Glisser une ligne : elle prend la place de celle que le pointeur survole.
// Au clavier : les flèches haut et bas sur la poignée. « premiere » : la colonne qui ne bouge pas.
export function ColonnesChoisies({ choisies, changer, nom, premiere, glisser }: { choisies: string[]; changer: Dispatch<SetStateAction<string[]>>; nom: (cle: string) => string; premiere: string; glisser: string }) {
  const [glisse, setGlisse] = useState<string | null>(null)
  const lignes = useRef(new Map<string, HTMLDivElement>())
  const deplacer = (cle: string, vers: number) =>
    changer((l) => {
      const de = l.indexOf(cle)
      if (de < 0 || vers < 0 || vers >= l.length || vers === de) return l
      const copie = l.filter((x) => x !== cle)
      copie.splice(vers, 0, cle)
      return copie
    })
  const bouger = (e: PointeurReact) => {
    if (!glisse) return
    const cible = choisies.findIndex((cle) => {
      const r = lignes.current.get(cle)?.getBoundingClientRect()
      return !!r && e.clientY >= r.top && e.clientY <= r.bottom
    })
    if (cible >= 0) deplacer(glisse, cible)
  }
  const auClavier = (cle: string) => (e: ToucheReact) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    deplacer(cle, choisies.indexOf(cle) + (e.key === 'ArrowUp' ? -1 : 1))
  }
  return (
    <div className="colonnes-choisies">
      <div className="deux-lignes" style={{ padding: '0 2px 6px' }}>
        <b>
          {choisies.length} colonne{choisies.length > 1 ? 's' : ''} choisie{choisies.length > 1 ? 's' : ''}
        </b>
        <span className="petit">{glisser}</span>
      </div>
      <div className="colonne-choisie fixe">
        <span className="colonne-poignee" aria-hidden="true" />
        <span className="colonne-nom">{premiere}</span>
        <span className="petit">fixe</span>
      </div>
      {choisies.map((cle) => (
        <div
          key={cle}
          className={`colonne-choisie${glisse === cle ? ' glisse' : ''}`}
          ref={(el) => {
            if (el) lignes.current.set(cle, el)
            else lignes.current.delete(cle)
          }}
        >
          <button
            type="button"
            className="colonne-poignee"
            aria-label={`Déplacer ${nom(cle)} : flèches haut et bas`}
            onKeyDown={auClavier(cle)}
            onPointerDown={(e) => {
              e.preventDefault()
              e.currentTarget.setPointerCapture(e.pointerId)
              setGlisse(cle)
            }}
            onPointerMove={bouger}
            onPointerUp={() => setGlisse(null)}
            onPointerCancel={() => setGlisse(null)}
          >
            ⋮⋮
          </button>
          <span className="colonne-nom">{nom(cle)}</span>
          <button type="button" className="colonne-retirer" aria-label={`Retirer ${nom(cle)}`} onClick={() => changer((l) => l.filter((x) => x !== cle))}>
            ×
          </button>
        </div>
      ))}
    </div>
  )
}
