'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { renommerClientAgence, retirerClientAgence } from '@/app/(app)/clients/actions'
import type { Client } from '@/lib/types'
import { Champ, Icone, Message, classeBouton } from './ui'

// Renommer un client d'agence : un seul champ, son nom.
export function FormRenommerClient({ client }: { client: Pick<Client, 'id' | 'nom' | 'agence_id'> }) {
  const [etat, action, enCours] = useActionState(renommerClientAgence, {})
  return (
    <form action={action}>
      <input type="hidden" name="id" value={client.id} />
      <Champ id="nom" label="Nom du client" maxLength={160} required defaultValue={etat.valeurs?.nom ?? client.nom} />
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      <div className="actions">
        <Link href={`/clients/${client.agence_id}`} className={classeBouton()}>
          Annuler
        </Link>
        <button type="submit" className={classeBouton('principal')} disabled={enCours}>
          <Icone nom="coche" />
          Renommer
        </button>
      </div>
    </form>
  )
}

// Retirer un client d'agence qui n'a ni bon de commande ni campagne.
export function FormRetirerClient({ client }: { client: Pick<Client, 'id' | 'nom' | 'agence_id'> }) {
  const [etat, action, enCours] = useActionState(retirerClientAgence, {})
  return (
    <form action={action}>
      <input type="hidden" name="id" value={client.id} />
      <p className="sous">Il n’a ni bon de commande ni campagne : il disparaît des clients de l’agence.</p>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      <div className="actions">
        <Link href={`/clients/${client.agence_id}`} className={classeBouton()}>
          Annuler
        </Link>
        <button type="submit" className={classeBouton('principal')} disabled={enCours}>
          <Icone nom="corbeille" />
          Retirer le client
        </button>
      </div>
    </form>
  )
}
