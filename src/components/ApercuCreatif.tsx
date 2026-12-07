'use client'

import { useEffect, useState } from 'react'
import { apercuDrive, type Apercu } from '@/app/drive/actions'
import type { FichierDrive } from '@/lib/drive'
import { lienDrive } from '@/lib/drive-lien'

// L'aperçu du créatif d'un ad, lu dans son lien Drive : une vignette par image ou vidéo, avec son nom.
// Une vidéo se regarde ici, sans ouvrir Drive. Rien ne s'affiche tant que le lien n'est pas un lien de Drive.

// Un fichier privé (Drive connecté) passe par Rubis, qui vérifie l'accès ; un fichier public, directement par Drive.
const vignette = (f: FichierDrive) => (f.prive ? `/api/drive/vignette?id=${encodeURIComponent(f.id)}` : `https://drive.google.com/thumbnail?id=${encodeURIComponent(f.id)}&sz=w400`)
const lecteur = (id: string) => `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview`

// « version » : change après un téléversement, pour relire le dossier. « retirer » : un bouton par fichier.
export function ApercuCreatif({ url, vous, version = 0, retirer, libre }: { url: string; vous?: boolean; version?: number; retirer?: (f: FichierDrive) => void; libre?: boolean }) {
  const [lu, setLu] = useState<{ url: string; version: number; apercu: Apercu } | null>(null)
  const [video, setVideo] = useState<FichierDrive | null>(null)
  const valable = Boolean(lienDrive(url))

  useEffect(() => {
    if (!valable) return
    let fini = false
    // On attend que le lien soit fini d'écrire avant d'aller lire Drive.
    const t = setTimeout(async () => {
      try {
        let apercu = await apercuDrive(url)
        // Juste après un téléversement, Drive peut mettre quelques secondes à lister le fichier : on relit, sans afficher « vide ».
        for (let essai = 0; version > 0 && apercu.fichiers.length === 0 && essai < 5 && !fini; essai++) {
          setLu({ url, version, apercu: { fichiers: [], probleme: 'Drive prépare le fichier envoyé…' } })
          await new Promise((r) => setTimeout(r, 2000))
          apercu = await apercuDrive(url)
        }
        if (!fini) setLu({ url, version, apercu })
      } catch {
        if (!fini) setLu({ url, version, apercu: { fichiers: [], probleme: 'Drive ne répond pas pour l’instant.' } })
      }
    }, 600)
    return () => {
      fini = true
      clearTimeout(t)
    }
  }, [url, valable, version])

  if (!valable) return null
  const brut = lu?.url === url ? lu.apercu : null
  // Plusieurs visuels permis (une demande de campagne) : la règle « une pub, un visuel » ne s'affiche pas.
  const apercu = brut && libre && brut.probleme?.startsWith('Le créatif contient') ? { ...brut, probleme: null } : brut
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
                    <button type="button" className="vignette video" onClick={() => setVideo(video?.id === f.id ? null : f)} aria-label={`Regarder ${f.nom}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={vignette(f)} alt="" referrerPolicy="no-referrer" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
                      <span className="lecture" aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      </span>
                    </button>
                  ) : (
                    <a className="vignette" href={`https://drive.google.com/file/d/${encodeURIComponent(f.id)}/view`} target="_blank" rel="noopener noreferrer" aria-label={`Ouvrir ${f.nom}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={vignette(f)} alt="" referrerPolicy="no-referrer" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
                    </a>
                  )}
                  <figcaption>
                    <span className="fort">{f.nom}</span>
                    <span className="petit sous">{f.genre === 'video' ? 'Vidéo' : 'Image'}</span>
                    {retirer && (
                      <button type="button" className="lien petit" onClick={() => retirer(f)}>
                        Retirer
                      </button>
                    )}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
          {video && (
            <div className="lecteur-video">
              {video.prive ? (
                <video src={`/api/drive/video?id=${encodeURIComponent(video.id)}`} controls autoPlay playsInline preload="metadata" />
              ) : (
                <iframe src={lecteur(video.id)} title="Vidéo du créatif" allow="autoplay; fullscreen" referrerPolicy="no-referrer" />
              )}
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
