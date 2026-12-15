'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

// Un filtre de la barre (maquette validée le 15/12/2026) : une pilule, noire quand le filtre est pris ; un menu de choix dessous.
// « radio » : un rond devant chaque choix, celui qui est pris en gris clair (menus de Media buying, maquette du 15/12/2026).
// « droite » : le menu s'ouvre aligné à droite, pour une pilule au bord droit de l'écran.
export function MenuFiltre({ label, valeur, actif, choix, radio = false, droite = false }: { label: string; valeur: string; actif: boolean; choix: { label: string; href: string; on: boolean; groupe?: string }[]; radio?: boolean; droite?: boolean }) {
  const [ouvert, setOuvert] = useState(false)
  const boite = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ouvert) return
    const fermer = (e: MouseEvent) => boite.current && !boite.current.contains(e.target as Node) && setOuvert(false)
    const echap = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(false)
    document.addEventListener('mousedown', fermer)
    document.addEventListener('keydown', echap)
    return () => {
      document.removeEventListener('mousedown', fermer)
      document.removeEventListener('keydown', echap)
    }
  }, [ouvert])
  return (
    <div className={`fm${radio ? ' radio' : ''}${droite ? ' droite' : ''}`} ref={boite}>
      <button type="button" className={`fm-pastille${actif ? ' actif' : ''}`} aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
        <span>{label}</span>
        <b>{valeur}</b>
        <span aria-hidden="true" className="fm-chevron">
          ▾
        </span>
      </button>
      {ouvert && (
        <div className="fm-liste verre" role="menu">
          {choix.map((c, i) => (
            <div key={c.href + i}>
              {c.groupe && <span className="petit fm-groupe">{c.groupe}</span>}
              <Link href={c.href} role="menuitemradio" aria-checked={c.on} className={`fm-choix${c.on ? ' on' : ''}`} onClick={() => setOuvert(false)} scroll={false}>
                {c.label}
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
