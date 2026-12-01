'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from './ui'

// Vignette d'une pièce (chèque, bordereau, avis) ; un clic l'affiche en grand, sur la page.
export function Apercu({ src, nom, quand }: { src: string; nom: string; quand: string }) {
  const [ouvert, setOuvert] = useState(false)
  useEffect(() => {
    if (!ouvert) return
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(false)
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [ouvert])

  return (
    <>
      <button type="button" className="piece" onClick={() => setOuvert(true)} aria-label={`Voir : ${nom}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" loading="lazy" />
        <span className="deux-lignes">
          <span className="fort">{nom}</span>
          <span className="petit">{quand}</span>
        </span>
      </button>
      {ouvert &&
        createPortal(
          <div className="fenetre visionneuse" role="dialog" aria-modal="true" aria-label={nom} onClick={() => setOuvert(false)}>
            <div className="entete-vision" onClick={(e) => e.stopPropagation()}>
              <span className="fort">{nom}</span>
              <span className="ligne">
                <a href={src} target="_blank" rel="noreferrer" className="btn controle">
                  <Icone nom="telecharger" />
                  Ouvrir
                </a>
                <button type="button" className="btn controle" onClick={() => setOuvert(false)}>
                  <Icone nom="croix" />
                  Fermer
                </button>
              </span>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={nom} onClick={(e) => e.stopPropagation()} />
          </div>,
          document.body,
        )}
    </>
  )
}
