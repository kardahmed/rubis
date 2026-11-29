'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { enregistrerClient } from '@/app/(app)/clients/actions'
import type { Client } from '@/lib/types'
import { ANeuf } from './ANeuf'
import { Champ, Icone, Message, Segment, classeBouton } from './ui'

function Formulaire({ client }: { client?: Client }) {
  const [etat, action, enCours] = useActionState(enregistrerClient, {})
  const v = (cle: keyof Client) => etat.valeurs?.[cle] ?? client?.[cle] ?? ''
  return (
    <form action={action}>
      {client && <input type="hidden" name="id" value={client.id} />}
      <Segment
        nom="type"
        label="Type de client"
        options={[
          ['pro', 'Professionnel'],
          ['particulier', 'Particulier'],
        ]}
        valeur={v('type') || 'pro'}
      />
      <div className="rangee">
        <Champ id="nom" label="Nom ou raison sociale" defaultValue={v('nom')} maxLength={160} required />
      </div>
      <div className="rangee">
        <Champ id="nif" label="NIF" defaultValue={v('nif')} maxLength={40} />
        <Champ id="contact" label="Contact" defaultValue={v('contact')} maxLength={120} />
      </div>
      <div className="rangee">
        <Champ id="adresse" label="Adresse" defaultValue={v('adresse')} maxLength={240} />
      </div>
      <div className="rangee">
        <Champ id="telephone" label="Téléphone" type="tel" placeholder="0550 00 00 00" defaultValue={v('telephone')} maxLength={40} />
        <Champ id="email" label="E-mail" type="email" placeholder="nom@exemple.com" defaultValue={v('email')} maxLength={160} />
      </div>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      <div className="actions">
        <Link href={client ? `/clients/${client.id}` : '/clients'} className={classeBouton()}>
          Annuler
        </Link>
        <button type="submit" className={classeBouton('principal')} disabled={enCours}>
          <Icone nom="coche" />
          Enregistrer le client
        </button>
      </div>
    </form>
  )
}

// Nouveau client : le formulaire repart de zéro après chaque enregistrement.
export function FormClient({ client }: { client?: Client }) {
  if (client) return <Formulaire client={client} />
  return (
    <ANeuf>
      <Formulaire />
    </ANeuf>
  )
}
