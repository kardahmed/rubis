'use client'

import { useState, useSyncExternalStore } from 'react'
import { Icone, classeBouton } from './ui'

const rien = () => () => {}
// L'appareil sait-il partager un fichier PDF ? Calculé une fois, côté navigateur.
let memo: boolean | null = null
function partagePossible() {
  if (memo === null) {
    try {
      memo = typeof navigator.share === 'function' && Boolean(navigator.canShare?.({ files: [new File([''], 'essai.pdf', { type: 'application/pdf' })] }))
    } catch {
      memo = false
    }
  }
  return memo
}

// « Partager » : ouvre le partage du téléphone avec le PDF, à envoyer par exemple sur WhatsApp.
// Le bouton n'apparaît que si l'appareil sait partager un fichier.
export function BoutonPartager({ href, nom, texte, genre = 'principal' }: { href: string; nom: string; texte: string; genre?: 'principal' | 'secondaire' }) {
  const possible = useSyncExternalStore(rien, partagePossible, () => false)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')

  if (!possible) return null

  async function partager() {
    setEnCours(true)
    setErreur('')
    try {
      const reponse = await fetch(href)
      if (!reponse.ok) throw new Error()
      const fichier = new File([await reponse.blob()], `${nom}.pdf`, { type: 'application/pdf' })
      await navigator.share({ files: [fichier], title: nom, text: texte })
    } catch (e) {
      // Fermer le partage sans choisir d'application n'est pas une erreur.
      if (!(e instanceof DOMException && e.name === 'AbortError')) setErreur('Le PDF n’a pas pu être partagé. Réessaie.')
    } finally {
      setEnCours(false)
    }
  }

  return (
    <>
      <button type="button" className={classeBouton(genre)} onClick={partager} disabled={enCours}>
        <Icone nom="envoi" />
        {enCours ? 'Préparation…' : 'Partager'}
      </button>
      {erreur && (
        <span className="petit" role="alert">
          {erreur}
        </span>
      )}
    </>
  )
}
