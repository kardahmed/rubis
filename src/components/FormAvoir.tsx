'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { creerAvoir } from '@/app/(app)/factures/actions'
import { da, lireMontant, nombre } from '@/lib/format'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'

type Props = {
  facture: { id: string; numero: string; client_nom: string; total: number; reste: number }
  // Rien n'est encore payé ni annulé : l'avoir peut couvrir toute la facture.
  entiere: boolean
  prochainNumero: string
  jour: string
}

// Fenêtre « Faire un avoir » : sur toute la facture (ou tout son reste), ou sur une partie.
export function FormAvoir({ facture, entiere, prochainNumero, jour }: Props) {
  const [etat, action, enCours] = useActionState(creerAvoir, {})
  const [portee, setPortee] = useState(etat.valeurs?.portee ?? 'tout')
  const [montant, setMontant] = useState(etat.valeurs?.montant ?? nombre(facture.reste))
  const tout = portee === 'tout'
  const m = tout ? facture.reste : lireMontant(montant)

  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Faire un avoir</h1>
        <p className="sous">
          Sur la facture {facture.numero} de {facture.client_nom}, {da(facture.total)}.
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name="facture_id" value={facture.id} />
        <Segment
          nom="portee"
          label="Montant de l’avoir"
          options={[
            ['tout', entiere ? 'Toute la facture' : 'Tout le reste à payer'],
            ['partie', 'Une partie'],
          ]}
          valeur={portee}
          surChoix={(v) => {
            setPortee(v)
            if (v === 'tout') setMontant(nombre(facture.reste))
          }}
        />
        <div className="rangee">
          <Champ
            id="montant"
            label="Montant (DA)"
            droite
            inputMode="numeric"
            value={tout ? nombre(facture.reste) : montant}
            onChange={(e) => setMontant(e.target.value)}
            readOnly={tout}
            required
          />
          <Champ id="date" label="Date de l’avoir" type="date" defaultValue={etat.valeurs?.date ?? jour} required />
        </div>
        <Champ id="motif" label="Motif" taille="plein" maxLength={240} defaultValue={etat.valeurs?.motif} placeholder="Par exemple : campagne annulée par le client" />
        <div className="encart">
          <span className="fort">Numéro de l’avoir</span>
          <span className="montant">{prochainNumero}</span>
        </div>
        {!entiere && <p className="note">Ce qui est déjà payé ou annulé ne peut pas passer dans un avoir : il reste {da(facture.reste)} à payer.</p>}
        {m > 0 && m < facture.reste && <p className="note">Après cet avoir, il restera {da(facture.reste - m)} à payer.</p>}
        <p className="remarque">
          <Icone nom="alerte" taille={16} />
          <span>L’avoir réduit ce que le client te doit sur cette facture. Une fois créé, il ne se modifie plus et ne se supprime plus.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={`/factures/${facture.id}`} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Créer l’avoir
          </button>
        </div>
      </form>
    </>
  )
}
