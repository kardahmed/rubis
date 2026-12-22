'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { enregistrerDepot, marquerPubliee, ouvrirDepot } from '@/app/partage/actions'
import { Icone, classeBouton } from './ui'

type Envoi = { nom: string; fait: number; rang: number; total: number }

// Les dimensions d'une image ou d'une vidéo, lues dans le navigateur (pour dire son format) ; rien si elles ne se lisent pas.
async function dimensions(f: File): Promise<{ largeur: number | null; hauteur: number | null }> {
  const rien = { largeur: null, hauteur: null }
  const lire = new Promise<{ largeur: number | null; hauteur: number | null }>((fin) => {
    if (f.type.startsWith('image/')) {
      createImageBitmap(f)
        .then((b) => {
          fin({ largeur: b.width, hauteur: b.height })
          b.close()
        })
        .catch(() => fin(rien))
      return
    }
    const video = document.createElement('video')
    const adresse = URL.createObjectURL(f)
    const finir = (d: { largeur: number | null; hauteur: number | null }) => {
      URL.revokeObjectURL(adresse)
      fin(d)
    }
    video.preload = 'metadata'
    video.onloadedmetadata = () => finir(video.videoWidth && video.videoHeight ? { largeur: video.videoWidth, hauteur: video.videoHeight } : rien)
    video.onerror = () => finir(rien)
    video.src = adresse
  })
  return Promise.race([lire, new Promise<typeof rien>((fin) => setTimeout(() => fin(rien), 8000))])
}

// Le dépôt d'un visuel par le designer (maquette validée le 22/12/2026) : il choisit ses fichiers, qui partent l'un après
// l'autre directement dans le Drive, avec la progression. Tout envoyé : la page se recharge (le visuel passe « À valider »).
// Un envoi qui échoue : le message, et le bouton reprend les fichiers qui restent.
export function DeposerFichiers({ jeton, visuel }: { jeton: string; visuel: string }) {
  const router = useRouter()
  const choix = useRef<HTMLInputElement>(null)
  const [envoi, setEnvoi] = useState<Envoi | null>(null)
  const [erreur, setErreur] = useState('')
  const [restants, setRestants] = useState<File[]>([])

  async function deposer(fichiers: File[]) {
    if (!fichiers.length) return
    setErreur('')
    let dossier = ''
    for (let i = 0; i < fichiers.length; i++) {
      const f = fichiers[i]
      const arreter = (message: string) => {
        setErreur(message)
        setRestants(fichiers.slice(i))
      }
      setEnvoi({ nom: f.name, fait: 0, rang: i + 1, total: fichiers.length })
      const dim = await dimensions(f)
      const o = await ouvrirDepot({ jeton, visuel, dossier, nom: f.name, type: f.type, taille: f.size }).catch(() => ({ erreur: 'Le dépôt n’a pas pu commencer. Réessayez.' }))
      if ('erreur' in o) {
        arreter(o.erreur)
        setEnvoi(null)
        return
      }
      dossier = o.dossier
      const id = await new Promise<string | null>((fin) => {
        const x = new XMLHttpRequest()
        x.open('PUT', o.session)
        x.setRequestHeader('Content-Type', f.type)
        x.upload.onprogress = (e) => e.lengthComputable && setEnvoi({ nom: f.name, fait: Math.round((e.loaded / e.total) * 100), rang: i + 1, total: fichiers.length })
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
      if (!id) {
        arreter(`« ${f.name} » n’a pas pu être envoyé. Vérifiez votre connexion, puis réessayez.`)
        setEnvoi(null)
        return
      }
      const r = await enregistrerDepot({ jeton, visuel, fichier: id, largeur: dim.largeur, hauteur: dim.hauteur }).catch(() => ({ erreur: 'Le fichier n’a pas pu être noté. Réessayez.' }))
      if (r.erreur) {
        arreter(r.erreur)
        setEnvoi(null)
        return
      }
    }
    setEnvoi(null)
    setRestants([])
    if (choix.current) choix.current.value = ''
    router.refresh()
  }

  return (
    <div className="televerser pile" style={{ gap: 8 }}>
      <input ref={choix} type="file" accept="image/*,video/*" multiple hidden style={{ display: 'none' }} onChange={(e) => e.target.files && deposer([...e.target.files])} />
      {!envoi && (
        <button type="button" className={classeBouton('secondaire', 'petit')} style={{ alignSelf: 'flex-start' }} onClick={() => (restants.length ? deposer(restants) : choix.current?.click())}>
          <Icone nom="televerser" taille={15} />
          {restants.length ? 'Reprendre l’envoi' : 'Déposer les fichiers'}
        </button>
      )}
      {envoi && (
        <div className="progression" role="status">
          <span className="petit">
            {envoi.total > 1 ? `${envoi.rang} sur ${envoi.total} : ` : ''}« {envoi.nom} », {envoi.fait} %
          </span>
          <span className="barre">
            <span style={{ width: `${envoi.fait}%` }} />
          </span>
        </div>
      )}
      {erreur && (
        <span className="sous petit" role="alert">
          {erreur}
        </span>
      )}
    </div>
  )
}

// Le community manager a publié : il colle le lien du post (s'il l'a) et marque la publication publiée.
export function MarquerPubliee({ jeton, publication }: { jeton: string; publication: string }) {
  const router = useRouter()
  const [lien, setLien] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  async function marquer() {
    setEnCours(true)
    setErreur('')
    const r = await marquerPubliee({ jeton, publication, lien }).catch(() => ({ erreur: 'La publication n’a pas pu être marquée. Réessayez.' }))
    setEnCours(false)
    if (r.erreur) setErreur(r.erreur)
    else router.refresh()
  }
  return (
    <div className="pile" style={{ gap: 8 }}>
      <div className="pu-envoi">
        <div className="champ">
          <label htmlFor={`post-${publication}`}>Lien du post, une fois publié</label>
          <input id={`post-${publication}`} type="url" placeholder="Coller le lien ici" maxLength={500} value={lien} onChange={(e) => setLien(e.target.value)} />
        </div>
        <button type="button" className={classeBouton('principal')} disabled={enCours} onClick={marquer}>
          <Icone nom="coche" />
          Marquer publiée
        </button>
      </div>
      {erreur && (
        <span className="sous petit" role="alert">
          {erreur}
        </span>
      )}
    </div>
  )
}
