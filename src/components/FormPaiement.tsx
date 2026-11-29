'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { enregistrerPaiement } from '@/app/(app)/factures/actions'
import { tauxTimbre, timbre, type Taux } from '@/lib/calculs'
import { da, lireMontant, nombre, taux } from '@/lib/format'
import type { ModePaiement } from '@/lib/types'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'

type Props = {
  facture: { id: string; numero: string; client_nom: string; reste: number }
  bareme: Taux
  jour: string
}

// Fenêtre « Enregistrer un paiement » : virement, chèque ou espèces.
export function FormPaiement({ facture, bareme, jour }: Props) {
  const [etat, action, enCours] = useActionState(enregistrerPaiement, {})
  const [mode, setMode] = useState<ModePaiement>((etat.valeurs?.mode as ModePaiement) || 'virement')
  const [montant, setMontant] = useState(nombre(facture.reste))

  const m = lireMontant(montant)
  const droit = mode === 'especes' ? timbre(m, bareme) : 0
  const apres = facture.reste - m

  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Enregistrer un paiement</h1>
        <p className="sous">
          Facture {facture.numero}, {facture.client_nom}
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name="facture_id" value={facture.id} />
        <div className="encart">
          <span className="fort">Reste à payer</span>
          <span className="montant">{da(facture.reste)}</span>
        </div>
        <Segment
          nom="mode"
          label="Mode de paiement"
          options={[
            ['virement', 'Virement'],
            ['cheque', 'Chèque'],
            ['especes', 'Espèces'],
          ]}
          valeur={mode}
          surChoix={(v) => setMode(v as ModePaiement)}
        />
        <div className="rangee">
          <Champ id="montant" label="Montant (DA)" droite inputMode="numeric" value={montant} onChange={(e) => setMontant(e.target.value)} required />
          <Champ
            id="date"
            label={mode === 'cheque' ? 'Date du chèque' : 'Date du paiement'}
            type="date"
            defaultValue={etat.valeurs?.date ?? jour}
            required
          />
        </div>
        {mode === 'cheque' && (
          <div className="rangee">
            <Champ id="cheque_numero" label="N° du chèque" defaultValue={etat.valeurs?.cheque_numero} maxLength={40} />
            <Champ id="cheque_banque" label="Banque" defaultValue={etat.valeurs?.cheque_banque} maxLength={120} />
          </div>
        )}
        {mode === 'especes' && (
          <>
            <div className="encart timbre">
              <div>
                <span>Montant du paiement</span>
                <span className="chiffre">{da(m)}</span>
              </div>
              <div>
                <span>Droit de timbre ({taux(tauxTimbre(m, bareme))}&nbsp;%)</span>
                <span className="chiffre">{da(droit)}</span>
              </div>
              <div className="trait" />
              <div className="fort">
                <span>À encaisser en espèces</span>
                <span className="chiffre">{da(m + droit)}</span>
              </div>
            </div>
            <p className="remarque">
              <Icone nom="coche" taille={16} />
              <span>Ce paiement en espèces est enregistré sur la facture et compté dans le chiffre d’affaires à déclarer.</span>
            </p>
          </>
        )}
        {m > 0 && m <= facture.reste && (
          <p className="note">
            {apres === 0 ? 'Après ce paiement, la facture sera payée en totalité.' : `Après ce paiement, il restera ${da(apres)} à payer.`}
          </p>
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={`/factures/${facture.id}`} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Enregistrer le paiement
          </button>
        </div>
      </form>
    </>
  )
}
