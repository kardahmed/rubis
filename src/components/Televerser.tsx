'use client'

import { useEffect, useRef, useState } from 'react'
import { ouvrirEnvoi, retirerFichierDrive, televersementPret } from '@/app/drive/actions'
import type { FichierDrive } from '@/lib/drive'
import { ApercuCreatif } from './ApercuCreatif'
import { Champ, Icone, classeBouton } from './ui'

type Props = {
  id: string
  // Le nom du champ envoyé avec le formulaire (le lien du dossier du créatif). Sans lui, seulement « surChange ».
  nom?: string
  valeur: string
  surChange?: (url: string) => void
  // Le client du créatif (son dossier Drive), et le nom du dossier créé pour ce créatif.
  client: string | null
  libelle: string
  label?: string
  vous?: boolean
  // Plusieurs visuels (une demande de campagne), sans la règle d'une pub.
  libre?: boolean
}

type Envoi = { nom: string; fait: number }

// Le créatif d'un ad : on téléverse sa vidéo ou son image, qui part directement dans le dossier Drive du client.
// Rubis crée un dossier par créatif. Si le Drive n'est pas connecté, on colle un lien Drive comme avant.
export function Televerser({ id, nom, valeur, surChange, client, libelle, label = 'Créatif', vous, libre }: Props) {
  // Contrôlé par le parent quand il suit les changements (« surChange ») ; sinon, gardé ici.
  const [local, setLocal] = useState(valeur)
  const url = surChange ? valeur : local
  const [pret, setPret] = useState<boolean | null>(null)
  const [envoi, setEnvoi] = useState<Envoi | null>(null)
  const [erreur, setErreur] = useState('')
  const [version, setVersion] = useState(0)
  const [lienVisible, setLienVisible] = useState(false)
  const choix = useRef<HTMLInputElement>(null)
  const t = (tu: string, v: string) => (vous ? v : tu)

  useEffect(() => {
    let fini = false
    televersementPret()
      .then((p) => !fini && setPret(p))
      .catch(() => !fini && setPret(false))
    return () => {
      fini = true
    }
  }, [])

  const changer = (u: string) => {
    setLocal(u)
    surChange?.(u)
  }

  // Un fichier après l'autre : l'adresse d'envoi chez Google, puis le fichier lui-même, avec la progression.
  async function envoyer(fichiers: File[]) {
    setErreur('')
    let dossier = url
    for (const f of fichiers) {
      setEnvoi({ nom: f.name, fait: 0 })
      const o = await ouvrirEnvoi({ dossier, client, libelle, nom: f.name, type: f.type, taille: f.size, libre }).catch(() => ({ erreur: t('Le téléversement n’a pas pu commencer. Réessaie.', 'Le téléversement n’a pas pu commencer. Réessayez.') }))
      if ('erreur' in o) {
        setErreur(o.erreur)
        break
      }
      dossier = o.dossier
      changer(o.dossier)
      const ok = await new Promise<boolean>((fin) => {
        const x = new XMLHttpRequest()
        x.open('PUT', o.session)
        x.setRequestHeader('Content-Type', f.type)
        x.upload.onprogress = (e) => e.lengthComputable && setEnvoi({ nom: f.name, fait: Math.round((e.loaded / e.total) * 100) })
        x.onload = () => fin(x.status >= 200 && x.status < 300)
        x.onerror = () => fin(false)
        x.send(f)
      })
      if (!ok) {
        setErreur(t(`« ${f.name} » n’a pas pu être envoyé. Vérifie ta connexion, puis réessaie.`, `« ${f.name} » n’a pas pu être envoyé. Vérifiez votre connexion, puis réessayez.`))
        break
      }
      setVersion((v) => v + 1)
    }
    setEnvoi(null)
    if (choix.current) choix.current.value = ''
  }

  async function retirer(f: FichierDrive) {
    setErreur('')
    const r = await retirerFichierDrive(f.id).catch(() => ({ erreur: 'Réessayez.' }))
    if (r.erreur) setErreur(r.erreur)
    else setVersion((v) => v + 1)
  }

  const champLien = (
    <Champ id={id} label={pret ? 'Lien du créatif dans Drive' : `${label} : lien Drive`} type="url" placeholder="https://drive.google.com/…" maxLength={490} value={url} name={undefined} onChange={(e) => changer(e.target.value.trim())} />
  )

  return (
    <div className="televerser pile" style={{ gap: 10 }}>
      {nom && <input type="hidden" name={nom} value={url} />}
      {pret ? (
        <>
          <div className="champ" style={{ flex: 'none' }}>
            <span className="etiquette-champ">{label}</span>
            <div className="ligne" style={{ gap: 12 }}>
              <input ref={choix} type="file" accept="video/*,image/*" multiple hidden style={{ display: 'none' }} onChange={(e) => e.target.files && envoyer([...e.target.files])} />
              <button type="button" className={classeBouton('secondaire')} disabled={Boolean(envoi)} onClick={() => choix.current?.click()}>
                <Icone nom="televerser" />
                {url ? 'Ajouter un fichier' : libre ? 'Téléverser vos visuels' : 'Téléverser la vidéo ou l’image'}
              </button>
              {!libre && <span className="sous petit">Une image, ou une vidéo avec au plus une image d’aperçu.</span>}
            </div>
          </div>
          {envoi && (
            <div className="progression" role="status">
              <span className="petit">
                Envoi de « {envoi.nom} » : {envoi.fait} %
              </span>
              <span className="barre">
                <span style={{ width: `${envoi.fait}%` }} />
              </span>
            </div>
          )}
          {!lienVisible ? (
            <button type="button" className="lien petit" style={{ alignSelf: 'flex-start' }} onClick={() => setLienVisible(true)}>
              {t('Ou colle un lien Drive', 'Ou collez un lien Drive')}
            </button>
          ) : (
            <div className="rangee">{champLien}</div>
          )}
        </>
      ) : pret === false ? (
        <div className="rangee">{champLien}</div>
      ) : null}
      {erreur && (
        <span className="sous" role="alert">
          {erreur}
        </span>
      )}
      <ApercuCreatif url={url} vous={vous} version={version} retirer={pret ? retirer : undefined} libre={libre} />
    </div>
  )
}
