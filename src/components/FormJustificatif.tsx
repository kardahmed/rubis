'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { joindreJustificatif } from '@/app/(app)/factures/actions'
import { Icone, Message, classeBouton } from './ui'
import { ZoneScan, type Joint } from './ZoneScan'

type Props = {
  paiement: { id: string; resume: string; deja: boolean }
  // Document attendu pour ce mode de paiement (« Reçu signé ») et libellé du bouton (« Scanner le reçu signé »).
  preuve: string
  bouton: string
  retour: { href: string; cle: string }
}

// Fenêtre « Joindre un justificatif » : pour un paiement enregistré sans image, ou pour remplacer la sienne.
export function FormJustificatif({ paiement, preuve, bouton, retour }: Props) {
  const [etat, action, enCours] = useActionState(joindreJustificatif, {})
  const [justificatif, setJustificatif] = useState('')
  const [joint, setJoint] = useState<Joint | null>(null)

  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">{paiement.deja ? 'Remplacer le justificatif' : 'Joindre un justificatif'}</h1>
        <p className="sous">{paiement.resume}</p>
      </div>
      <form action={action}>
        <input type="hidden" name="id" value={paiement.id} />
        <input type="hidden" name="retour" value={retour.cle} />
        <input type="hidden" name="justificatif" value={justificatif} />
        <ZoneScan
          genre="piece"
          bouton={bouton}
          document={preuve}
          titre="Document scanné"
          texte={() => 'Enregistre pour l’attacher au paiement.'}
          remplacer="Choisir une autre image"
          joint={joint}
          ancien={justificatif}
          surResultat={(r, j) => {
            if (r.chemin) setJustificatif(r.chemin)
            setJoint(j)
          }}
        />
        <p className="note">Photo ou PDF. L’image sert de justificatif pour ta déclaration.</p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour.href} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || !justificatif}>
            <Icone nom="coche" />
            Enregistrer
          </button>
        </div>
      </form>
    </>
  )
}
