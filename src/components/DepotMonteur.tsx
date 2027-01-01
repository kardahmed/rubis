'use client'

// Le dépôt du monteur (proposition validée le 31/12/2026), par le lien de la page Stratégie créatives, sans compte : il
// choisit la vidéo finale d'une vidéo, qui part directement dans le Drive, avec la progression. Envoyée : la page se
// recharge, la vidéo est là. En déposer une autre remplace la première.
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { enregistrerDepotVideoMonteur, ouvrirDepotVideoMonteur } from '@/app/partage/actions'
import { direDuree, direPoids } from '@/lib/envoi-publications'
import { formatDuFichier, type FichierVideo } from '@/lib/missions'
import { EcartsFichier, FORMES, mesurer } from './VideoFinale'
import { Icone, classeBouton } from './ui'

export function DeposerVideoMonteur({ jeton, video, format, fichier, ouvert }: { jeton: string; video: string; format: string; fichier: FichierVideo | null; ouvert: boolean }) {
  const router = useRouter()
  const choix = useRef<HTMLInputElement>(null)
  const [envoi, setEnvoi] = useState<{ nom: string; fait: number } | null>(null)
  const [erreur, setErreur] = useState('')

  async function deposer(f: File | undefined) {
    if (!f) return
    setErreur('')
    const finir = (message: string) => {
      setErreur(message)
      setEnvoi(null)
      if (choix.current) choix.current.value = ''
    }
    setEnvoi({ nom: f.name, fait: 0 })
    const m = await mesurer(f)
    const o = await ouvrirDepotVideoMonteur({ jeton, video, nom: f.name, type: f.type, taille: f.size }).catch(() => ({ erreur: 'Le dépôt n’a pas pu commencer. Réessayez.' }))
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
    if (!id) return finir(`« ${f.name} » n’a pas pu être envoyée. Vérifiez votre connexion, puis réessayez.`)
    const r = await enregistrerDepotVideoMonteur({ jeton, video, fichier: id, largeur: m.largeur, hauteur: m.hauteur, duree: m.duree }).catch(() => ({ erreur: 'La vidéo n’a pas pu être notée. Réessayez.' }))
    if (r.erreur) return finir(r.erreur)
    setEnvoi(null)
    if (choix.current) choix.current.value = ''
    router.refresh()
  }

  const forme = fichier ? formatDuFichier(fichier) : ''
  const detail = fichier
    ? [forme ? FORMES[forme] : '', fichier.duree ? direDuree(fichier.duree) : '', fichier.taille ? direPoids(fichier.taille) : '', fichier.le ? `déposée le ${fichier.le.slice(8, 10)}/${fichier.le.slice(5, 7)}` : ''].filter(Boolean).join(', ')
    : ''
  if (!fichier && !ouvert) return <span className="sous">—</span>
  return (
    <div className="televerser pile" style={{ gap: 8 }}>
      <input ref={choix} type="file" accept="video/mp4,video/quicktime" hidden style={{ display: 'none' }} aria-label="Vidéo finale" onChange={(e) => deposer(e.target.files?.[0])} />
      {fichier && !envoi && (
        <span className="ligne" style={{ gap: 10, minWidth: 0 }}>
          <i className="pj-mini" style={{ width: forme === 'paysage' ? 40 : 22, height: forme === 'paysage' ? 22 : 39, backgroundImage: `url("/partage/${jeton}/vignette?id=${fichier.id}")` }} aria-hidden="true" />
          <span className="deux-lignes" style={{ minWidth: 0 }}>
            <span className="fort pj-depot-nom">{fichier.nom}</span>
            <span className="petit">{detail}</span>
            <EcartsFichier format={format} fichier={fichier} />
          </span>
        </span>
      )}
      {ouvert && !envoi && (
        <button type="button" className={classeBouton('secondaire', 'petit')} style={{ alignSelf: 'flex-start' }} onClick={() => choix.current?.click()}>
          <Icone nom="televerser" taille={15} />
          {fichier ? 'Remplacer' : 'Déposer la vidéo'}
        </button>
      )}
      {envoi && (
        <div className="progression" role="status">
          <span className="petit">
            « {envoi.nom} », {envoi.fait} %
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
