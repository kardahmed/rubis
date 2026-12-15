'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { apercuPub, type ApercuPub } from '@/app/(app)/media-buying/actions'

// La vignette du créatif d'une pub (maquette validée le 15/12/2026) : un clic l'ouvre en grand, par-dessus la page.
// « En grand » : l'aperçu que Meta donne de la pub, avec sa vidéo ou son image, son texte et son bouton.
// « classe » et « children » : l'écran Créatifs garde sa propre vignette (plus grande, avec « Vidéo » ou « Image » écrit dessus).
export function VignettePub({ ad, nom, genre, vignette, classe = 'pub-vignette', children }: { ad: string; nom: string; genre: 'video' | 'image' | ''; vignette: string; classe?: string; children?: ReactNode }) {
  const [ouvert, setOuvert] = useState(false)
  const [apercu, setApercu] = useState<ApercuPub | null>(null)
  const [cassee, setCassee] = useState(false)

  useEffect(() => {
    if (!ouvert) return
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(false)
    document.addEventListener('keydown', touche)
    const avant = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', touche)
      document.body.style.overflow = avant
    }
  }, [ouvert])

  const ouvrir = async () => {
    setOuvert(true)
    // L'adresse de l'aperçu ne dure pas : elle est redemandée si la fenêtre a déjà échoué, gardée sinon tant que la page reste ouverte.
    if (apercu && 'src' in apercu) return
    setApercu(null)
    try {
      setApercu(await apercuPub(ad))
    } catch {
      setApercu({ probleme: 'Rubis n’a pas pu demander l’aperçu. Réessaie.' })
    }
  }

  const image = vignette && !cassee
  return (
    <>
      <button type="button" className={`${classe} ${genre}`} onClick={ouvrir} aria-label={`Voir le créatif de ${nom || 'cette pub'} en grand`} title="Voir en grand">
        {image ? (
          // Vignette servie par Meta : pas par l'optimiseur d'images.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={vignette} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setCassee(true)} />
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="9" cy="9" r="1.6" />
            <path d="M21 15l-4.5-4.5L7 21" />
          </svg>
        )}
        {children}
        {genre === 'video' && !children && (
          <span className="pub-lecture" aria-hidden="true">
            <svg width="9" height="9" viewBox="0 0 10 10">
              <path d="M3 2l5 3-5 3z" fill="currentColor" />
            </svg>
          </span>
        )}
      </button>
      {ouvert &&
        createPortal(
          <div className="modale-fond" onMouseDown={(e) => e.target === e.currentTarget && setOuvert(false)}>
            <div className="verre dialogue pub-apercu" role="dialog" aria-modal="true" aria-label={`Créatif de ${nom || 'la pub'}`}>
              <div className="ligne" style={{ gap: 12, alignItems: 'flex-start' }}>
                <div className="deux-lignes" style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ overflowWrap: 'anywhere' }}>{nom || 'Pub sans nom'}</b>
                  <span className="petit">{genre === 'video' ? 'Vidéo' : genre === 'image' ? 'Image' : 'Créatif'}, comme Meta la montre dans le fil d’un téléphone</span>
                </div>
                <button type="button" className="pub-fermer" onClick={() => setOuvert(false)} aria-label="Fermer">
                  ✕
                </button>
              </div>
              {!apercu ? (
                <p className="attente">Meta prépare l’aperçu…</p>
              ) : 'src' in apercu ? (
                <iframe className="pub-cadre" src={apercu.src} title={`Aperçu de ${nom || 'la pub'}`} width={apercu.largeur} height={Math.max(apercu.hauteur, 560)} sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" allow="autoplay; fullscreen; encrypted-media" referrerPolicy="no-referrer" />
              ) : (
                <>
                  {image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="pub-grande" src={vignette} alt="" referrerPolicy="no-referrer" />
                  )}
                  <p className="sous">{apercu.probleme}</p>
                </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
