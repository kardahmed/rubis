'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { ajouterClient, renommerClient, retirerClient } from '@/app/(espace)/espace/actions'
import { Champ, Icone, Message, classeBouton } from './ui'

// L'agence ajoute un de ses clients : un seul champ, son nom. Lui ne voit pas Rubis.
export function FormNouveauClient() {
  const [etat, action, enCours] = useActionState(ajouterClient, {})
  return (
    <>
      <div>
        <h1>Nouveau client</h1>
        <p className="sous">Vous l’ajoutez à vos clients. Lui ne voit pas Rubis.</p>
      </div>
      <form action={action}>
        <div className="rangee">
          <Champ id="nom" label="Nom du client" maxLength={160} required defaultValue={etat.valeurs?.nom ?? ''} />
        </div>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Ensuite, vous partagez ses accès, puis vous créez son bon de commande.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href="/espace/clients" className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Ajouter le client
          </button>
        </div>
      </form>
    </>
  )
}

// L'agence renomme un de ses clients.
export function FormRenommerClientAgence({ client }: { client: { id: string; nom: string } }) {
  const [etat, action, enCours] = useActionState(renommerClient, {})
  return (
    <>
      <h1>Renommer le client</h1>
      <form action={action}>
        <input type="hidden" name="client_id" value={client.id} />
        <div className="rangee">
          <Champ id="nom" label="Nom du client" maxLength={160} required defaultValue={etat.valeurs?.nom ?? client.nom} />
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href="/espace/clients" className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Renommer
          </button>
        </div>
      </form>
    </>
  )
}

// L'agence retire un de ses clients, s'il n'a ni bon de commande ni campagne.
export function FormRetirerClientAgence({ client }: { client: { id: string; nom: string } }) {
  const [etat, action, enCours] = useActionState(retirerClient, {})
  return (
    <>
      <h1>Retirer {client.nom} ?</h1>
      <form action={action}>
        <input type="hidden" name="client_id" value={client.id} />
        <p className="sous">Il n’a ni bon de commande ni campagne : il disparaît de vos clients.</p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href="/espace/clients" className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="corbeille" />
            Retirer le client
          </button>
        </div>
      </form>
    </>
  )
}
