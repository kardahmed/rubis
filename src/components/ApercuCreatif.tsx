'use client'

import { useEffect, useState } from 'react'
import { apercuDrive, type Apercu } from '@/app/drive/actions'
import { lienDrive } from '@/lib/drive-lien'

// L'aperçu du créatif d'un ad, lu dans son lien Drive : une vignette par image ou vidéo, avec son nom.
// Une vidéo se regarde ici, sans ouvrir Drive. Rien ne s'affiche tant que le lien n'est pas un lien de Drive.

const vignette = (id: string) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w400`
const lecteur = (id: string) => `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview`

export function ApercuCreatif({ url, vous }: { url: string; vous?: boolean }) {
  const [lu, setLu] = useState<{ url: string; apercu: Apercu } | null>(null)
  const [video, setVideo] = useState<string | null>(null)
  const valable = Boolean(lienDrive(url))

  useEffect(() => {
    if (!valable) return
    let fini = false
    // On attend que le lien soit fini d'écrire avant d'aller lire Drive.
    const t = setTimeout(async () => {
      try {
        const apercu = await apercuDrive(url)
        if (!fini) setLu({ url, apercu })
      } catch {
        if (!fini) setLu({ url, apercu: { fichiers: [], probleme: 'Drive ne répond pas pour l’instant.' } })
      }
    }, 600)
    return () => {
      fini = true
      clearTimeout(t)
    }
  }, [url, valable])

  if (!valable) return null
  const apercu = lu?.url === url ? lu.apercu : null
  const aVideo = apercu?.fichiers.some((f) => f.genre === 'video')
  return (
    <div className="apercu-creatif">
      <span className="etiquette-champ">Aperçu du créatif, lu dans Drive</span>
      {!apercu ? (
        <span className="sous">Lecture du lien Drive…</span>
      ) : (
        <>
          {apercu.fichiers.length > 0 && (
            <div className="vignettes">
              {apercu.fichiers.map((f) => (
                <figure key={f.id}>
                  {f.genre === 'video' ? (
                    <button type="button" className="vignette video" onClick={() => setVideo(video === f.id ? null : f.id)} aria-label={`Regarder ${f.nom}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={vignette(f.id)} alt="" referrerPolicy="no-referrer" loading="lazy" />
                      <span className="lecture" aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      </span>
                    </button>
                  ) : (
                    <a className="vignette" href={`https://drive.google.com/file/d/${encodeURIComponent(f.id)}/view`} target="_blank" rel="noopener noreferrer" aria-label={`Ouvrir ${f.nom}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={vignette(f.id)} alt="" referrerPolicy="no-referrer" loading="lazy" />
                    </a>
                  )}
                  <figcaption>
                    <span className="fort">{f.nom}</span>
                    <span className="petit sous">{f.genre === 'video' ? 'Vidéo' : 'Image'}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
          {video && (
            <div className="lecteur-video">
              <iframe src={lecteur(video)} title="Vidéo du créatif" allow="autoplay; fullscreen" referrerPolicy="no-referrer" />
            </div>
          )}
          {apercu.probleme && <span className="sous">{apercu.probleme}</span>}
          {aVideo && !apercu.probleme && (
            <span className="petit sous">{vous ? 'Cliquez' : 'Clique'} sur la vidéo pour la regarder ici, sans ouvrir Drive. L’image d’aperçu est celle que Meta montre avant la lecture ; sans elle, Meta en prend une dans la vidéo.</span>
          )}
        </>
      )}
    </div>
  )
}
