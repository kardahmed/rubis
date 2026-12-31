'use client'

// « Partager avec le monteur » (proposition validée le 31/12/2026), sous la vidéo finale, dans la fenêtre d'une vidéo : le
// lien sans compte de la page Stratégie créatives, où le monteur dépose la vidéo finale de chaque vidéo. Le lien créé :
// son adresse, « Copier le lien », « Retirer le lien ». La fenêtre garde ce qui y est saisi.
import { useState } from 'react'
import { partagerAvecMonteur } from '@/app/(app)/clients/projets-actions'
import { Copier } from './Copier'
import { Icone, classeBouton } from './ui'

export function LienMonteur({ mission, page, jeton: depart, origine }: { mission: string; page: string; jeton: string | null; origine: string }) {
  const [jeton, setJeton] = useState(depart)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')

  async function changer(retirer: boolean) {
    setEnCours(true)
    setErreur('')
    const r = await partagerAvecMonteur({ mission, page, retirer }).catch(() => ({ erreur: retirer ? 'Le lien n’a pas pu être retiré. Réessaie.' : 'Le lien n’a pas pu être créé. Réessaie.' }))
    setEnCours(false)
    if ('erreur' in r) setErreur(r.erreur)
    else setJeton(r.jeton)
  }

  const alerte = erreur && (
    <span className="sous petit" role="alert">
      {erreur}
    </span>
  )
  if (!jeton)
    return (
      <div className="pile pu-lien-monteur" style={{ gap: 6 }}>
        <button type="button" className={classeBouton('secondaire', 'petit')} style={{ alignSelf: 'flex-start' }} disabled={enCours} onClick={() => changer(false)}>
          <Icone nom="lien" taille={15} />
          Partager avec le monteur
        </button>
        {alerte}
      </div>
    )
  const url = `${origine}/partage/${jeton}`
  return (
    <div className="pile pu-lien-monteur" style={{ gap: 6 }}>
      <div className="ligne entre">
        <span className="ligne fort" style={{ gap: 8 }}>
          <Icone nom="lien" taille={17} />
          Lien pour le monteur
        </span>
        <button type="button" className="lien petit" disabled={enCours} onClick={() => changer(true)}>
          Retirer le lien
        </button>
      </div>
      <div className="pj-fichier">
        <span className="pj-flex" style={{ overflowWrap: 'anywhere' }}>
          {url}
        </span>
        <Copier texte={url} label="Copier le lien" />
      </div>
      {alerte}
    </div>
  )
}
