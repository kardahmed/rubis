'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { enregistrerFrais, supprimerFrais } from '@/app/(app)/frais/actions'
import { saisieCentimes } from '@/lib/format'
import type { Client, Frais } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'

type Props = { frais?: Frais; clients: Client[] }

function Formulaire({ frais, clients }: Props) {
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
          <Champ id="montant" label="Montant" droite inputMode="decimal" defaultValue={v?.montant ?? (frais ? saisieCentimes(frais.montant) : '')} />
          <Segment
            nom="devise"
            label="Devise"
            options={[
              ['DZD', 'DA'],
              ['USD', '$'],
            ]}
            valeur={v?.devise ?? frais?.devise ?? 'DZD'}
          />
        </div>
        <div className="rangee">
          <div className="champ">
            <label htmlFor="client_id">Pour quel client</label>
            <select id="client_id" name="client_id" className="choix" defaultValue={v?.client_id ?? frais?.client_id ?? ''}>
              <option value="">Moi (aucun client)</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                </option>
              ))}
            </select>
          </div>
          <Champ id="prochain_paiement" label="Prochain paiement" type="date" defaultValue={v?.prochain_paiement ?? frais?.prochain_paiement ?? ''} />
        </div>
        <p className="note">En dollars, le montant en DA s’affiche dès que le taux du dollar est saisi dans Mes informations.</p>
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

export function FormFrais({ frais, clients }: Props) {
  if (frais) return <Formulaire frais={frais} clients={clients} />
  return (
    <ANeuf>
      <Formulaire clients={clients} />
    </ANeuf>
  )
}
