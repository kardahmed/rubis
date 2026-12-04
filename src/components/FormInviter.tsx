'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { inviterClient, retirerAcces } from '@/app/(app)/clients/espace-actions'
import { Copier } from './Copier'
import { Icone, Message, classeBouton } from './ui'

type Props = {
  client: { id: string; nom: string; email: string }
  // Adresse de connexion de son compte, s'il est déjà invité.
  compte: string | null
  // Faux tant que la clé secrète n'est pas dans les variables de l'hébergement.
  cle: boolean
  // Mon nom, pour signer le message.
  agence: string
  retour: string
}

// Fenêtre « Inviter dans son espace » : crée le compte du client et un lien d'invitation à lui envoyer.
// Le client ouvre le lien, choisit son mot de passe, et arrive dans son espace.
export function FormInviter({ client, compte, cle, agence, retour }: Props) {
  const [etat, action, enCours] = useActionState(inviterClient, {})
  const adresse = compte ?? client.email
  const message = etat.lien
    ? `Bonjour,\n\nVoici le lien pour ouvrir votre espace client et choisir votre mot de passe :\n${etat.lien}\n\nCe lien est valable 7 jours.\n\n${agence}`.trim()
    : ''
  return (
    <>
      <div>
        <h1>{compte ? 'Renvoyer l’invitation' : 'Inviter dans son espace'}</h1>
        <p className="sous">{client.nom}. Il ouvre le lien, choisit son mot de passe, puis arrive dans son espace.</p>
      </div>
      {!cle && (
        <Message genre="erreur">
          Il manque la clé secrète Supabase dans les variables de l’hébergement (SUPABASE_SECRET_KEY). Sans elle, Rubis ne peut pas créer le compte d’un client.
        </Message>
      )}
      <div className="ligne entre">
        <span>Adresse de connexion</span>
        <span className="fort" style={{ overflowWrap: 'anywhere', textAlign: 'right' }}>
          {adresse || 'Aucune adresse e-mail dans sa fiche'}
        </span>
      </div>
      {etat.lien ? (
        <div className="pile">
          <div className="champ">
            <label htmlFor="lien">Lien d’invitation</label>
            <input id="lien" className="saisie" readOnly value={etat.lien} onFocus={(e) => e.currentTarget.select()} />
          </div>
          <div className="ligne">
            <Copier texte={etat.lien} label="Copier le lien" />
            <Copier texte={message} label="Copier le message" />
            {adresse && (
              <a href={`mailto:${adresse}?subject=${encodeURIComponent('Votre espace client')}&body=${encodeURIComponent(message)}`} className="lien petit" style={{ fontWeight: 600 }}>
                Ouvrir dans ta messagerie
              </a>
            )}
          </div>
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>Ce lien ne s’affiche qu’une fois : envoie-le maintenant. Il marche 7 jours, jusqu’à ce que le client choisisse son mot de passe.</span>
          </p>
        </div>
      ) : (
        <form action={action} className="pile">
          <input type="hidden" name="id" value={client.id} />
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>
              {compte
                ? 'Un nouveau lien remplace l’ancien : l’ancien ne marche plus.'
                : 'Rubis crée le compte du client, puis te donne un lien à lui envoyer. L’envoi automatique par e-mail arrive avec les e-mails automatiques.'}
            </span>
          </p>
          {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
          <div className="actions">
            <Link href={retour} className={classeBouton()}>
              Annuler
            </Link>
            <button type="submit" className={classeBouton('principal')} disabled={enCours || !cle || !adresse}>
              <Icone nom="envoi" />
              Créer le lien d’invitation
            </button>
          </div>
        </form>
      )}
      {etat.lien && (
        <div className="actions">
          <Link href={retour} className={classeBouton('principal')}>
            Fermer
          </Link>
        </div>
      )}
      {compte && !etat.lien && (
        <form action={retirerAcces}>
          <input type="hidden" name="id" value={client.id} />
          <button type="submit" className="lien-action">
            <Icone nom="croix" taille={16} />
            Retirer son accès à l’espace
          </button>
        </form>
      )}
    </>
  )
}
