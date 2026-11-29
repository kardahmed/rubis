'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { enregistrerFrais, supprimerFrais } from '@/app/(app)/frais/actions'
import { nombre } from '@/lib/format'
import type { Frais } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'

function Formulaire({ frais }: { frais?: Frais }) {
  const [etat, action, enCours] = useActionState(enregistrerFrais, {})
  const v = etat.valeurs
  return (
    <>
      <h1>{frais ? 'Modifier l’abonnement' : 'Ajouter un abonnement'}</h1>
      <form action={action}>
        {frais && <input type="hidden" name="id" value={frais.id} />}
        <div className="rangee">
          <Champ id="nom" label="Abonnement" placeholder="Outil de design, assistant IA, nom de domaine…" defaultValue={v?.nom ?? frais?.nom} maxLength={160} required />
        </div>
        <Segment
          nom="rythme"
          label="Rythme"
          options={[
            ['mensuel', 'Mensuel'],
            ['annuel', 'Annuel'],
          ]}
          valeur={v?.rythme ?? frais?.rythme ?? 'mensuel'}
        />
        <div className="rangee">
          <Champ id="montant" label="Montant (DA)" droite inputMode="numeric" defaultValue={v?.montant ?? (frais ? nombre(frais.montant) : '')} />
          <Champ id="prochain_paiement" label="Prochain paiement" type="date" defaultValue={v?.prochain_paiement ?? frais?.prochain_paiement ?? ''} />
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href="/frais" className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Enregistrer l’abonnement
          </button>
        </div>
      </form>
      {frais && (
        <form action={supprimerFrais}>
          <input type="hidden" name="id" value={frais.id} />
          <button type="submit" className="lien-action">
            <Icone nom="croix" taille={16} />
            Supprimer cet abonnement
          </button>
        </form>
      )}
    </>
  )
}

export function FormFrais({ frais }: { frais?: Frais }) {
  if (frais) return <Formulaire frais={frais} />
  return (
    <ANeuf>
      <Formulaire />
    </ANeuf>
  )
}
