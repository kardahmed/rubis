'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { relierFacture } from '@/app/(app)/ads/actions'
import { Icone, Message, classeBouton } from './ui'

// Fenêtre « Relier la facture » d'un bon de commande terminé : la facture qui le règle.
export function FormFactureBudget({
  id,
  sous,
  aFacturer,
  factures,
  reliee,
  nouvelle,
  retour,
}: {
  id: string
  sous: string
  // « 525 000 DA : budget consommé 420 000 DA, commission 25 % »
  aFacturer: string
  factures: { id: string; label: string }[]
  // Numéro de la facture déjà reliée, s'il y en a une.
  reliee: string | null
  // Lien pour créer la facture de ce client.
  nouvelle: string
  retour: string
}) {
  const [etat, action, enCours] = useActionState(relierFacture, {})
  return (
    <>
      <div>
        <h1>Relier la facture</h1>
        <p className="sous">{sous}</p>
      </div>
      <form action={action} className="pile">
        <input type="hidden" name="id" value={id} />
        <div className="encart">
          <span className="fort">À facturer</span>
          <span style={{ textAlign: 'right' }}>{aFacturer}</span>
        </div>
        {reliee && (
          <div className="ligne entre">
            <span>
              Facture reliée : <span className="fort">{reliee}</span>
            </span>
            <button type="submit" name="action" value="retirer" className="lien-action" formNoValidate disabled={enCours}>
              <Icone nom="croix" taille={16} />
              Retirer le lien
            </button>
          </div>
        )}
        {factures.length === 0 ? (
          <p className="sous">Ce client n’a pas de facture validée libre. Crée d’abord la facture, valide-la, puis reviens la relier.</p>
        ) : (
          <div className="champ">
            <label htmlFor="facture">{reliee ? 'Relier une autre facture' : 'Facture de ce bon de commande'}</label>
            <select id="facture" name="facture" className="choix" defaultValue={etat.valeurs?.facture ?? ''} required>
              <option value="">Choisir une facture validée</option>
              {factures.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Un bon de commande se paie une fois consommé. La facture se crée comme les autres, dans « Factures » : ici, tu dis seulement laquelle le règle.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
            Annuler
          </Link>
          <Link href={nouvelle} className={classeBouton()}>
            <Icone nom="plus" />
            Créer la facture
          </Link>
          {factures.length > 0 && (
            <button type="submit" className={classeBouton('principal')} disabled={enCours}>
              <Icone nom="coche" />
              Relier cette facture
            </button>
          )}
        </div>
      </form>
    </>
  )
}
