'use client'

// La vidéo finale d'une vidéo (maquette validée le 31/12/2026) : je la dépose dans la fenêtre de la vidéo, elle part
// directement dans le Drive du projet (dossier Vidéos), et c'est elle que Rubis publie. Une seule vidéo : en déposer une
// autre remplace la première (qui part à la corbeille du Drive).
import { useRouter } from 'next/navigation'
import { useRef, useState, type ReactNode } from 'react'
import { enregistrerDepotVideo, ouvrirDepotVideo, retirerVideoFinale } from '@/app/(app)/clients/projets-actions'
import { direDuree, direPoids, ecartsFichier } from '@/lib/envoi-publications'
import { formatDuFichier, type FichierVideo } from '@/lib/missions'
import { Icone, classeBouton } from './ui'

type Mesures = { largeur: number | null; hauteur: number | null; duree: number | null }

// Les dimensions et la durée, lues dans le navigateur ; rien si elles ne se lisent pas.
export function mesurer(f: File): Promise<Mesures> {
  const rien: Mesures = { largeur: null, hauteur: null, duree: null }
  const lire = new Promise<Mesures>((fin) => {
    const video = document.createElement('video')
    const adresse = URL.createObjectURL(f)
    const finir = (m: Mesures) => {
      URL.revokeObjectURL(adresse)
      fin(m)
    }
    video.preload = 'metadata'
    video.onloadedmetadata = () =>
      finir({
        largeur: video.videoWidth || null,
        hauteur: video.videoHeight || null,
        duree: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null,
      })
    video.onerror = () => finir(rien)
    video.src = adresse
  })
  return Promise.race([lire, new Promise<Mesures>((fin) => setTimeout(() => fin(rien), 8000))])
}

export const FORMES = { story: '9:16', portrait: '4:5', carré: '1:1', paysage: '16:9' } as const

// Ce qui cloche avec le fichier déposé (audit du 31/12/2026) : une autre forme que celle prévue, ou trop court.
export function EcartsFichier({ format, fichier }: { format: string; fichier: FichierVideo }) {
  return ecartsFichier(format, fichier).map((x) => (
    <span key={x} className="sv-trace attention">
      <Icone nom="alerte" taille={13} />
      {x}
    </span>
  ))
}

// « format » : celui prévu pour la vidéo. « lecteur » : dans la carte de la vidéo, le fichier se regarde sur place.
// « lecture » : rien à changer (vidéo annulée ou partie). « children » : ce qui se place sous la vidéo finale.
export function VideoFinale({
  mission,
  page,
  video,
  fichier,
  format,
  lecteur,
  lecture,
  children,
}: {
  mission: string
  page: string
  video: string
  fichier: FichierVideo | null
  format: string
  lecteur?: boolean
  lecture?: boolean
  children?: ReactNode
}) {
  const router = useRouter()
  const choix = useRef<HTMLInputElement>(null)
  const [envoi, setEnvoi] = useState<{ nom: string; fait: number } | null>(null)
  const [erreur, setErreur] = useState('')
  const [sur, setSur] = useState(false)
  const [retrait, setRetrait] = useState(false)

  async function deposer(f: File | undefined) {
    if (!f) return
    setErreur('')
    setSur(false)
    const finir = (message: string) => {
      setErreur(message)
      setEnvoi(null)
      if (choix.current) choix.current.value = ''
    }
    setEnvoi({ nom: f.name, fait: 0 })
    const m = await mesurer(f)
    const o = await ouvrirDepotVideo({ mission, page, video, nom: f.name, type: f.type, taille: f.size }).catch(() => ({ erreur: 'Le dépôt n’a pas pu commencer. Réessaie.' }))
    if ('erreur' in o) return finir(o.erreur)
    const id = await new Promise<string | null>((fin) => {
      const x = new XMLHttpRequest()
      x.open('PUT', o.session)
      x.setRequestHeader('Content-Type', f.type)
      x.upload.onprogress = (e) => e.lengthComputable && setEnvoi({ nom: f.name, fait: Math.round((e.loaded / e.total) * 100) })
      x.onload = () => {
        if (x.status < 200 || x.status >= 300) return fin(null)
        try {
          const r = JSON.parse(x.responseText) as { id?: unknown }
          fin(typeof r.id === 'string' ? r.id : null)
        } catch {
          fin(null)
        }
      }
      x.onerror = () => fin(null)
      x.send(f)
    })
    if (!id) return finir(`« ${f.name} » n’a pas pu être envoyée. Vérifie ta connexion, puis réessaie.`)
    const r = await enregistrerDepotVideo({ mission, page, video, fichier: id, largeur: m.largeur, hauteur: m.hauteur, duree: m.duree }).catch(() => ({
      erreur: 'La vidéo n’a pas pu être notée. Réessaie.',
    }))
    if (r.erreur) return finir(r.erreur)
    setEnvoi(null)
    if (choix.current) choix.current.value = ''
    router.refresh()
  }

  async function retirer() {
    setRetrait(true)
    setErreur('')
    const r = await retirerVideoFinale({ mission, page, video }).catch(() => ({ erreur: 'La vidéo n’a pas pu être retirée. Réessaie.' }))
    setRetrait(false)
    setSur(false)
    if (r.erreur) setErreur(r.erreur)
    else router.refresh()
  }

  const forme = fichier ? formatDuFichier(fichier) : ''
  const detail = fichier
    ? [
        forme ? FORMES[forme] : '',
        fichier.duree ? direDuree(fichier.duree) : '',
        fichier.taille ? direPoids(fichier.taille) : '',
        fichier.le ? `déposée le ${fichier.le.slice(8, 10)}/${fichier.le.slice(5, 7)}` : '',
      ]
        .filter(Boolean)
        .join(', ')
    : ''
  const champ = <input ref={choix} type="file" accept="video/mp4,video/quicktime" aria-label="Vidéo finale" onChange={(e) => deposer(e.target.files?.[0])} />
  return (
    <fieldset className="champ plein televerser">
      <legend className={lecteur ? 'hors-ecran' : undefined}>Vidéo finale</legend>
      {lecteur && fichier && !envoi && <video key={fichier.id} className={`sv-lecteur ${forme || 'paysage'}`} src={`/api/drive/video?id=${fichier.id}`} controls preload="metadata" playsInline />}
      {envoi ? (
        <div className="progression" role="status">
          <span className="petit">
            « {envoi.nom} », {envoi.fait} %
          </span>
          <span className="barre">
            <span style={{ width: `${envoi.fait}%` }} />
          </span>
        </div>
      ) : fichier ? (
        <ul className="pj-depot-liste sv-fichier">
          <li>
            {!lecteur && (
              <i
                className="pj-mini"
                style={{ width: forme === 'paysage' ? 40 : 22, height: forme === 'paysage' ? 22 : 39, backgroundImage: `url("/api/drive/vignette?id=${fichier.id}")` }}
                aria-hidden="true"
              />
            )}
            <span className="deux-lignes" style={{ minWidth: 0 }}>
              <span className="fort pj-depot-nom">{fichier.nom}</span>
              <span className="petit">{detail}</span>
              <EcartsFichier format={format} fichier={fichier} />
            </span>
            {sur ? (
              <span className="ligne" style={{ gap: 6 }}>
                <button type="button" className={classeBouton('secondaire', 'petit')} disabled={retrait} onClick={retirer}>
                  <Icone nom="corbeille" taille={15} />
                  Oui, retirer
                </button>
                <button type="button" className={classeBouton('nu', 'petit')} onClick={() => setSur(false)}>
                  Non
                </button>
              </span>
            ) : (
              <span className="ligne sv-actions-fichier" style={{ gap: 6 }}>
                {!lecteur && (
                  <a className={classeBouton('nu', 'petit')} href={`/api/drive/video?id=${fichier.id}`} target="_blank" rel="noreferrer">
                    <Icone nom="oeil" taille={15} />
                    Voir
                  </a>
                )}
                <a className={classeBouton('nu', 'petit')} href={`/api/drive/video?id=${fichier.id}&telecharger=1`} download>
                  <Icone nom="telecharger" taille={15} />
                  Télécharger
                </a>
                {!lecture && (
                  <label className={classeBouton('secondaire', 'petit')} style={{ position: 'relative', overflow: 'hidden', cursor: 'pointer' }}>
                    <Icone nom="televerser" taille={15} />
                    Remplacer
                    <span className="hors-ecran">{champ}</span>
                  </label>
                )}
                {!lecture && (
                  <button type="button" className={classeBouton('nu', 'petit')} onClick={() => setSur(true)}>
                    <Icone nom="corbeille" taille={15} />
                    Retirer
                  </button>
                )}
              </span>
            )}
          </li>
        </ul>
      ) : lecture ? (
        <p className="sous">Pas de vidéo finale.</p>
      ) : (
        <label className="depot pu-depot-video">
          <span className="depot-icone">
            <Icone nom="televerser" taille={24} />
          </span>
          <span className="fort" style={{ fontSize: 17 }}>
            Dépose la vidéo finale ici
          </span>
          <span className="sous">ou clique pour choisir le fichier, MP4 ou MOV, 300 Mo au plus</span>
          {champ}
        </label>
      )}
      {erreur && (
        <span className="sous petit" role="alert">
          {erreur}
        </span>
      )}
      {children}
    </fieldset>
  )
}
