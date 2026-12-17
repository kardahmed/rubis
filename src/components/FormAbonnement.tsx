'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { enregistrerAbonnement, supprimerAbonnement } from '@/app/(app)/abonnements/actions'
import { saisieCentimes } from '@/lib/format'
import type { Abonnement, Client, Frais } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { TableElementsAbonnement, type ElementRefacture, type Reglages } from './ElementsAbonnement'
import { Champ, Icone, Message, classeBouton } from './ui'

// « depuis » : ouvert depuis la fiche d'un client (onglet Abonnements) ; on y revient.
type Props = { abonnement?: Abonnement; clients: Client[]; frais: Frais[]; reglages: Reglages; echeanceDefaut: string; clientInitial?: string; depuis?: string }

function Formulaire({ abonnement, clients, frais, reglages, echeanceDefaut, clientInitial, depuis }: Props) {
  const retour = depuis ? `/clients/${depuis}?onglet=abonnements` : '/abonnements'
  const [etat, action, enCours] = useActionState(enregistrerAbonnement, {})
  const [lignes, setLignes] = useState<ElementRefacture[]>(() =>
    (abonnement?.elements ?? []).map((e, i) => ({
      cle: i,
      nom: e.nom,
      frais_id: e.frais_id ?? '',
      devise: e.devise,
      cout: e.frais_id ? '' : saisieCentimes(e.cout_an),
      prix: e.prix_an === null ? '' : saisieCentimes(e.prix_an),
    })),
  )
  const [suivante, setSuivante] = useState(Math.max(lignes.length, 1))
  const vide = (cle: number): ElementRefacture => ({ cle, nom: '', frais_id: '', devise: 'DZD', cout: '', prix: '' })
  const depart: ElementRefacture[] = lignes.length || abonnement ? lignes : [vide(0)]

  return (
    <>
      <h1>{abonnement ? 'Modifier l’abonnement' : 'Ajouter un abonnement'}</h1>
      <form action={action}>
        {abonnement && <input type="hidden" name="id" value={abonnement.id} />}
        {depuis && <input type="hidden" name="depuis" value={depuis} />}
        <input type="hidden" name="elements" value={JSON.stringify(depart.map(({ nom, frais_id, devise, prix, cout }) => ({ nom, frais_id, devise, prix, cout })))} />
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
        <TableElementsAbonnement
          lignes={depart}
          modifier={setLignes}
          frais={frais}
          reglages={reglages}
          ajouter={() => {
            setLignes([...depart, vide(suivante)])
            setSuivante((n) => n + 1)
          }}
        />
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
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
          {depuis && <input type="hidden" name="depuis" value={depuis} />}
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
