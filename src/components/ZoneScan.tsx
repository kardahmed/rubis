'use client'

import { useRef, useState } from 'react'
import { scanner, type GenreScan, type ResultatScan } from '@/actions/scan'
import { reduire } from '@/lib/image'
import { Icone, Message, classeBouton } from './ui'

// Ce qui est joint : l'aperçu de l'image (absent pour un PDF) et si les champs ont été lus dessus.
export type Joint = { apercu: string | null; lu: boolean }

type Props = {
  genre: GenreScan
  // Avant le scan : libellé du bouton, par exemple « Scanner le chèque ».
  bouton: string
  facultatif?: boolean
  // Après le scan : nom du document, titre, explication, libellé pour recommencer.
  document: string
  titre: string
  texte: (lu: boolean) => string
  remplacer: string
  joint: Joint | null
  // Image déjà gardée, à retirer du casier quand une autre la remplace.
  ancien?: string
  surResultat: (resultat: ResultatScan, joint: Joint) => void
}

// Zone de scan : un bouton pour photographier ou choisir le document, puis la vignette et ce que le scan a rempli.
export function ZoneScan({ genre, bouton, facultatif, document: nom, titre, texte, remplacer, joint, ancien, surResultat }: Props) {
  const champ = useRef<HTMLInputElement>(null)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  const [avis, setAvis] = useState('')

  async function envoyer(fichier: File | undefined) {
    if (!fichier) return
    setEnCours(true)
    setErreur('')
    setAvis('')
    try {
      const pret = await reduire(fichier, 2000, 'image/jpeg')
      const donnees = new FormData()
      donnees.set('genre', genre)
      donnees.set('fichier', pret)
      if (ancien) donnees.set('ancien', ancien)
      const resultat = await scanner(donnees)
      if (resultat.erreur) setErreur(resultat.erreur)
      else {
        if (joint?.apercu) URL.revokeObjectURL(joint.apercu)
        setAvis(resultat.avis ?? '')
        surResultat(resultat, { apercu: resultat.apercu ?? (pret.type === 'application/pdf' ? null : URL.createObjectURL(pret)), lu: Boolean(resultat.champs) })
      }
    } catch {
      setErreur('Ce fichier ne peut pas être lu. Essaie avec une photo JPEG ou PNG, ou un PDF.')
    } finally {
      setEnCours(false)
      if (champ.current) champ.current.value = ''
    }
  }

  const declencheur = (libelle: string, bas = false) => (
    <button type="button" className={classeBouton('secondaire', bas ? 'bas' : '')} onClick={() => champ.current?.click()} disabled={enCours}>
      <Icone nom="scan" />
      {enCours ? 'Envoi en cours…' : libelle}
    </button>
  )

  return (
    <>
      <input
        ref={champ}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        hidden
        aria-label={joint ? remplacer : bouton}
        onChange={(e) => envoyer(e.target.files?.[0])}
      />
      {joint ? (
        <div className="zone-scan">
          <div className="vignette" role="img" aria-label={`Image du document : ${nom}`}>
            {/* Aperçu local de l'image qui vient d'être choisie : elle n'a pas d'adresse sur le site. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {joint.apercu ? <img src={joint.apercu} alt="" /> : nom}
          </div>
          <div className="corps">
            <div className="titre">
              <Icone nom="coche" taille={16} />
              <span>{titre}</span>
            </div>
            <div className="note">{texte(joint.lu)}</div>
            <div>{declencheur(remplacer, true)}</div>
          </div>
        </div>
      ) : (
        <div className="ligne" style={{ gap: '8px 12px' }}>
          {declencheur(bouton)}
          {facultatif && <span className="note">Facultatif</span>}
        </div>
      )}
      {avis && <p className="note">{avis}</p>}
      {erreur && <Message genre="erreur">{erreur}</Message>}
    </>
  )
}
