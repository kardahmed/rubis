'use client'

// Le menu ⋯ d'une page de projet (maquette validée le 20/12/2026) : la reporter, la réattribuer à un autre projet du
// client, l'annuler. Chaque choix ouvre sa fenêtre.
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Icone, type NomIcone } from './ui'

export function MenuPage({ choix }: { choix: { label: string; href: string; icone: NomIcone }[] }) {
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
    <div className="sv-menu" ref={boite}>
      <button type="button" className="btn-icone" aria-label="Actions de la page" aria-haspopup="menu" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" style={{ flex: 'none' }}>
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {ouvert && (
        <div className="sv-liste verre" role="menu">
          {choix.map((c) => (
            <Link key={c.href} href={c.href} role="menuitem" className="sv-choix" scroll={false} onClick={() => setOuvert(false)}>
              <Icone nom={c.icone} taille={16} />
              {c.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
