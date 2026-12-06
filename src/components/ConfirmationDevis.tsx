'use client'

import { useEffect, useRef } from 'react'
import { dateFr, jourDe } from '@/lib/calculs'
import { da } from '@/lib/format'
import type { VersionDevis } from '@/lib/versions'
import { Icone, classeBouton } from './ui'

export type Reponse = 'accepter' | 'refuser'

type Props = {
  reponse: Reponse
  numero: string
  client: string
  // La dernière version envoyée au client ; aucune pour un brouillon.
  version?: VersionDevis
  // Des paiements annuels : l'accord crée l'abonnement du client.
  avecAbonnement: boolean
  enCours: boolean
  fermer: () => void
}

// Confirmation avant « Marquer comme accepté » ou « Marquer comme refusé » (demandée le 06/12/2026, après un refus par erreur).
// Fenêtre native, dans la couche du dessus et à l'intérieur du formulaire du devis : son bouton envoie le formulaire
// comme avant (enregistrement, puis changement d'état). Échap, « Annuler » ou un clic sur le fond la ferment.
export function ConfirmationDevis({ reponse, numero, client, version, avecAbonnement, enCours, fermer }: Props) {
  const fenetre = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (fenetre.current && !fenetre.current.open) fenetre.current.showModal()
  }, [])
  const accepte = reponse === 'accepter'
  const mot = accepte ? 'accepté' : 'refusé'
  const remarque = accepte
    ? `Le devis passe « Accepté » : il ne se modifie plus, et tu peux le facturer.${avecAbonnement ? ' L’abonnement du client se crée avec ses paiements annuels.' : ''}`
    : 'Le devis passe « Refusé » : il ne se modifie plus et ne se facture pas. Ce choix est définitif.'

  return (
    <dialog
      ref={fenetre}
      className="confirmation"
      aria-labelledby="confirmation-titre"
      onCancel={(e) => {
        e.preventDefault()
        if (!enCours) fermer()
      }}
      onClick={(e) => e.target === e.currentTarget && !enCours && fermer()}
    >
      <div className="verre dialogue">
        <div className="pile" style={{ gap: 2 }}>
          <h1 id="confirmation-titre">Marquer le devis comme {mot}&nbsp;?</h1>
          <p className="sous">
            Devis {numero}
            {client ? `, ${client}` : ''}.
          </p>
        </div>
        {version && (
          <div className="encart" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
            <div className="cle-valeur">
              <span>
                Version {version.numero}, envoyée le {dateFr(jourDe(version.envoyee_le))}
              </span>
              <span>{da(version.total)}</span>
            </div>
          </div>
        )}
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>{remarque}</span>
        </p>
        <div className="actions">
          <button type="button" className={classeBouton()} onClick={fermer} disabled={enCours}>
            Annuler
          </button>
          <button type="submit" name="intention" value={reponse} className={classeBouton('principal')} disabled={enCours}>
            {accepte && <Icone nom="coche" />}
            Marquer comme {mot}
          </button>
        </div>
      </div>
    </dialog>
  )
}
