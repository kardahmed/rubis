'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { enregistrerAbonnement, supprimerAbonnement } from '@/app/(app)/abonnements/actions'
import { nombre } from '@/lib/format'
import type { Abonnement, Client } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { TableElements, type ElementSaisi } from './Elements'
import { Champ, Icone, Message, classeBouton } from './ui'

type Props = { abonnement?: Abonnement; clients: Client[]; echeanceDefaut: string; clientInitial?: string }

function Formulaire({ abonnement, clients, echeanceDefaut, clientInitial }: Props) {
  const [etat, action, enCours] = useActionState(enregistrerAbonnement, {})
  const [lignes, setLignes] = useState<ElementSaisi[]>(() =>
    (abonnement?.elements ?? []).map((e, i) => ({ cle: i, nom: e.nom, prix: nombre(e.prix_an), cout: nombre(e.cout_an) })),
  )
  const [suivante, setSuivante] = useState(Math.max(lignes.length, 1))
  const depart: ElementSaisi[] = lignes.length || abonnement ? lignes : [{ cle: 0, nom: '', prix: '', cout: '' }]

  return (
    <>
      <h1>{abonnement ? 'Modifier l’abonnement' : 'Ajouter un abonnement'}</h1>
      <form action={action}>
        {abonnement && <input type="hidden" name="id" value={abonnement.id} />}
        <input type="hidden" name="elements" value={JSON.stringify(depart.map(({ nom, prix, cout }) => ({ nom, prix, cout })))} />
        <div className="rangee">
          <div className="champ">
            <label htmlFor="client_id">Client</label>
            <select id="client_id" name="client_id" className="choix" defaultValue={etat.valeurs?.client_id ?? abonnement?.client_id ?? clientInitial ?? ''} required>
              <option value="">Choisir un client</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                </option>
              ))}
            </select>
          </div>
          <Champ id="echeance" label="Prochaine échéance" taille="court" type="date" defaultValue={etat.valeurs?.echeance ?? abonnement?.echeance ?? echeanceDefaut} required />
        </div>
        <TableElements
          lignes={depart}
          modifier={setLignes}
          ajouter={() => {
            setLignes([...depart, { cle: suivante, nom: '', prix: '', cout: '' }])
            setSuivante((n) => n + 1)
          }}
        />
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href="/abonnements" className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Enregistrer l’abonnement
          </button>
        </div>
      </form>
      {abonnement && (
        <form action={supprimerAbonnement}>
          <input type="hidden" name="id" value={abonnement.id} />
          <button type="submit" className="lien-action">
            <Icone nom="croix" taille={16} />
            Supprimer cet abonnement
          </button>
        </form>
      )}
    </>
  )
}

export function FormAbonnement(props: Props) {
  if (props.abonnement) return <Formulaire {...props} />
  return (
    <ANeuf>
      <Formulaire {...props} />
    </ANeuf>
  )
}
