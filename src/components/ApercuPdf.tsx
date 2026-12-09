'use client'

import { useRef, useState } from 'react'
import { Icone, classeBouton } from './ui'

// Aperçu d'un PDF (devis, facture, brouillon compris) dans une fenêtre par-dessus la page, sans changer d'onglet.
// Le téléchargement se fait depuis la fenêtre.
export function ApercuPdf({ href, nom, label = 'Voir le PDF' }: { href: string; nom: string; label?: string }) {
  const fenetre = useRef<HTMLDialogElement>(null)
  // L'adresse change à chaque ouverture : le PDF est relu, avec le dernier enregistrement.
  const [cle, setCle] = useState(0)
  const ouvrir = () => {
    setCle(Date.now())
    fenetre.current?.showModal()
  }
  const fermer = () => fenetre.current?.close()
  const fichier = `${nom.replace(/[^\p{L}\p{N}\- ]+/gu, ' ').trim()}.pdf`
  return (
    <>
      <button type="button" className={classeBouton()} onClick={ouvrir}>
        <Icone nom="oeil" />
        {label}
      </button>
      <dialog
        ref={fenetre}
        className="apercu-pdf"
        aria-label={nom}
        onMouseDown={(e) => e.target === e.currentTarget && fermer()}
      >
        <div className="verre dialogue">
          <div className="apercu-pdf-tete">
            <h1>{nom}</h1>
            <div className="apercu-pdf-actions">
              <a href={href} download={fichier} className={classeBouton('principal')}>
                <Icone nom="telecharger" />
                Télécharger
              </a>
              <button type="button" className={classeBouton()} onClick={fermer}>
                <Icone nom="croix" />
                Fermer
              </button>
            </div>
          </div>
          {cle > 0 && <iframe key={cle} src={`${href}${href.includes('?') ? '&' : '?'}v=${cle}#view=FitH`} title={nom} className="apercu-pdf-cadre" />}
        </div>
      </dialog>
    </>
  )
}
