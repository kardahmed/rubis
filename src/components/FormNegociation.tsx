'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { noterNegociation } from '@/app/(app)/devis/actions'
import { dateFr } from '@/lib/calculs'
import { da, lireMontant } from '@/lib/format'
import { Champ, Icone, Message, classeBouton } from './ui'

type Props = {
  devis: { id: string; numero: string }
  jour: string
  // La dernière version envoyée au client : son numéro, son jour et son total.
  version: { numero: number; date: string; total: number } | null
  // Devis déjà accepté : le client demande des changements, le devis repasse « En négociation ».
  accepte?: boolean
}

// Fenêtre « Le client négocie » (maquette validée le 06/12/2026) : la date, le montant qu'il propose s'il en donne un,
// et ce qu'il demande. Le devis passe ensuite « En négociation ».
export function FormNegociation({ devis, jour, version, accepte }: Props) {
  const [etat, action, enCours] = useActionState(noterNegociation, {})
  const v = etat.valeurs
  const [montant, setMontant] = useState(v?.montant ?? '')
  const propose = montant.trim() ? lireMontant(montant) : null

  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">{accepte ? 'Le client demande des changements' : 'Le client négocie'}</h1>
        <p className="sous">
          {accepte
            ? `Le devis ${devis.numero} est accepté. Note ce qu’il demande : le devis repasse « En négociation », tu ajoutes les services, puis tu envoies la nouvelle version.`
            : `Note sa demande sur le devis ${devis.numero}.`}
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name="devis_id" value={devis.id} />
        <div className="rangee">
          <Champ id="jour_demande" label="Date" type="date" taille="court" max={jour} required defaultValue={v?.date ?? jour} />
          <Champ
            id="montant"
            label="Montant qu’il propose (facultatif)"
            unite="DA"
            droite
            inputMode="numeric"
            montant
            value={montant}
            onChange={(e) => setMontant(e.target.value)}
          />
        </div>
        <div className="champ">
          <label htmlFor="demande">Ce que le client demande</label>
          <textarea id="demande" name="demande" className="saisie" rows={3} maxLength={1000} required defaultValue={v?.demande ?? ''} />
        </div>
        {version && (
          <div className="encart" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <div className="cle-valeur">
              <span>
                Version {version.numero}, envoyée le {dateFr(version.date)}
              </span>
              <span>{da(version.total)}</span>
            </div>
            {propose !== null && (
              <>
                <div className="cle-valeur">
                  <span>Proposé par le client</span>
                  <span>{da(propose)}</span>
                </div>
                <div className="trait" />
                <div className="cle-valeur">
                  <span>Écart</span>
                  <span>{da(version.total - propose)}</span>
                </div>
              </>
            )}
          </div>
        )}
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Le devis passe « En négociation ». Change ensuite les prix ou les services : chaque changement est noté, et chaque envoi garde sa version.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={`/devis/${devis.id}`} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Enregistrer la demande
          </button>
        </div>
      </form>
    </>
  )
}
