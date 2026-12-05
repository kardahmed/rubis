'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { deposerCheque, rejeterCheque } from '@/app/(app)/factures/actions'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'
import { ZoneScan, type Joint } from './ZoneScan'

type Props = {
  genre: 'depot' | 'rejet'
  cheque: { id: string; facture_id: string; resume: string; montant: string; facture: string }
  jour: string
  // Trésorerie : les comptes en banque en DA où le chèque peut être déposé (le principal d'abord).
  comptes?: { id: string; nom: string; principal: boolean }[]
}

// Fenêtres du suivi d'un chèque : déposé à la banque (bordereau), ou rejeté par la banque (avis de rejet).
export function FormCheque({ genre, cheque, jour, comptes = [] }: Props) {
  const [etat, action, enCours] = useActionState(genre === 'depot' ? deposerCheque : rejeterCheque, {})
  const [justificatif, setJustificatif] = useState('')
  const [joint, setJoint] = useState<Joint | null>(null)
  const [motif, setMotif] = useState(etat.valeurs?.motif ?? 'Sans provision')
  const depot = genre === 'depot'

  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">{depot ? 'Chèque déposé à la banque' : 'Chèque rejeté par la banque'}</h1>
        <p className="sous">{cheque.resume}</p>
      </div>
      <form action={action}>
        <input type="hidden" name="id" value={cheque.id} />
        <input type="hidden" name="justificatif" value={justificatif} />
        {!depot && (
          <Segment
            nom="motif"
            label="Motif du rejet"
            options={[
              ['Sans provision', 'Sans provision'],
              ['Signature ou montant non conforme', 'Signature ou montant non conforme'],
              ['Autre', 'Autre'],
            ]}
            valeur={motif}
            surChoix={setMotif}
          />
        )}
        {!depot && motif === 'Autre' && <Champ id="precision" label="Préciser le motif" taille="plein" maxLength={160} defaultValue={etat.valeurs?.precision} />}
        <div className="rangee">
          <Champ id="date" label={depot ? 'Date du dépôt' : 'Date du rejet'} type="date" defaultValue={etat.valeurs?.date ?? jour} required />
          {depot && comptes.length > 0 ? (
            <div className="champ">
              <label htmlFor="compte_id">Déposé sur</label>
              <select id="compte_id" name="compte_id" className="choix" defaultValue={etat.valeurs?.compte_id ?? (comptes.find((c) => c.principal) ?? comptes[0]).id}>
                {comptes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.principal ? `${c.nom} (principal)` : c.nom}
                  </option>
                ))}
              </select>
            </div>
          ) : depot ? (
            <Champ id="banque" label="Banque et agence" maxLength={120} defaultValue={etat.valeurs?.banque} placeholder="Par exemple : BNA Chéraga" />
          ) : (
            <Champ id="frais" label="Frais de rejet de ta banque (DA)" droite inputMode="numeric" defaultValue={etat.valeurs?.frais ?? '0'} />
          )}
        </div>
        <ZoneScan
          genre="piece"
          bouton={depot ? 'Scanner le bordereau de dépôt' : 'Scanner l’avis de rejet'}
          facultatif
          document={depot ? 'Bordereau de dépôt' : 'Avis de rejet'}
          titre="Document scanné"
          texte={() => 'Il reste attaché au chèque.'}
          remplacer="Choisir une autre image"
          joint={joint}
          ancien={justificatif}
          surResultat={(r, j) => {
            if (r.chemin) setJustificatif(r.chemin)
            setJoint(j)
          }}
        />
        <p className="remarque">
          <Icone nom={depot ? 'coche' : 'alerte'} taille={16} />
          <span>
            {depot
              ? 'Le chèque passe à « Déposé à la banque ». Il restera à confirmer son encaissement ou son rejet.'
              : `Le paiement ne compte plus : ${cheque.montant} redeviennent à payer sur ${cheque.facture}. Les frais de rejet vont dans tes frais bancaires.`}
          </span>
        </p>
        {depot && comptes.length > 0 && (
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>Il entre dans l’argent du travail de ce compte quand tu confirmes son encaissement.</span>
          </p>
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={`/factures/${cheque.facture_id}`} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom={depot ? 'coche' : 'croix'} />
            {depot ? 'Enregistrer le dépôt' : 'Enregistrer le rejet'}
          </button>
        </div>
      </form>
    </>
  )
}
