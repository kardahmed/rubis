'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import type { EtatEquipe } from '@/lib/equipe'
import type { Etat } from '@/lib/types'
import { Copier } from './Copier'
import { Champ, Icone, Message, classeBouton } from './ui'

// Les fenêtres de l'équipe d'une agence (maquette validée le 27/12/2026), dans son espace (« vous ») et dans Rubis (« tu »).
// Chaque fenêtre reçoit l'action de son côté : la même fenêtre sert au propriétaire de l'agence et à moi.

type ActionEquipe = (etat: EtatEquipe, formData: FormData) => Promise<EtatEquipe>
type ActionSimple = (etat: Etat, formData: FormData) => Promise<Etat>

// Inviter un project manager (son nom, son adresse, les clients à lui confier), ou lui renvoyer son lien (« membre »).
// Après l'envoi : où l'e-mail est parti, et le lien en secours (dans Rubis toujours ; dans l'espace, si l'e-mail n'est pas parti).
export function FormInviterMembre({
  action,
  agence,
  clients,
  membre,
  champs,
  retour,
  tu = false,
}: {
  action: ActionEquipe
  agence: string
  clients: { id: string; nom: string }[]
  membre?: { id: string; nom: string; email: string }
  // Champs cachés propres à un côté (dans Rubis : l'agence).
  champs?: Record<string, string>
  retour: string
  tu?: boolean
}) {
  const [etat, envoyer, enCours] = useActionState(action, {})
  // Après une erreur, les clients cochés restent cochés (l'action les rend à la suite, séparés par des virgules).
  const coches = (etat.valeurs?.client ?? '').split(',')
  return (
    <>
      <div>
        <h1>{membre ? 'Renvoyer l’invitation' : 'Inviter un project manager'}</h1>
        <p className="sous">{membre ? `${membre.nom}, ${membre.email}` : agence}</p>
      </div>
      {etat.lien ? (
        <>
          {etat.envoye && <Message genre="ok">Invitation envoyée par e-mail à {etat.envoye}.</Message>}
          {etat.echec && <Message genre="erreur">{tu ? `L’e-mail n’est pas parti (${etat.echec}). Envoie le lien toi-même.` : `L’e-mail n’est pas parti (${etat.echec}). Envoyez-lui ce lien vous-même.`}</Message>}
          {(tu || etat.echec) && (
            <div className="pile">
              <div className="champ">
                <label htmlFor="lien">Lien d’invitation</label>
                <input id="lien" className="saisie" readOnly value={etat.lien} onFocus={(e) => e.currentTarget.select()} />
              </div>
              <div className="ligne">
                <Copier texte={etat.lien} label="Copier le lien" />
              </div>
            </div>
          )}
          <div className="actions">
            <Link href={retour} className={classeBouton('principal')}>
              Fermer
            </Link>
          </div>
        </>
      ) : (
        <form action={envoyer}>
          {Object.entries(champs ?? {}).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          {membre ? (
            <>
              <input type="hidden" name="membre" value={membre.id} />
              <p className="remarque">
                <Icone nom="info" taille={16} />
                <span>Un nouveau lien remplace l’ancien : l’ancien ne marche plus.</span>
              </p>
            </>
          ) : (
            <>
              <div className="rangee">
                <Champ id="nom" label="Nom" maxLength={120} required defaultValue={etat.valeurs?.nom ?? ''} />
                <Champ id="email" label="Email" type="email" maxLength={254} required defaultValue={etat.valeurs?.email ?? ''} />
              </div>
              {clients.length > 0 && (
                <fieldset className="champ">
                  <legend>Clients à lui confier</legend>
                  <div className="coches">
                    {clients.map((c) => (
                      <label key={c.id}>
                        <input type="checkbox" name="client" value={c.id} defaultChecked={coches.includes(c.id)} />
                        {c.nom}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </>
          )}
          {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
          <div className="actions">
            <Link href={retour} className={classeBouton()}>
              Annuler
            </Link>
            <button type="submit" className={classeBouton('principal')} disabled={enCours}>
              <Icone nom="envoi" />
              Envoyer l’invitation
            </button>
          </div>
        </form>
      )}
    </>
  )
}

// Retirer un project manager de l'équipe : son compte est supprimé, ses clients reviennent au propriétaire.
export function FormRetirerMembre({
  action,
  membre,
  proprietaire,
  champs,
  retour,
  tu = false,
}: {
  action: ActionSimple
  membre: { id: string; nom: string; clients: number }
  proprietaire: string
  champs?: Record<string, string>
  retour: string
  tu?: boolean
}) {
  const [etat, envoyer, enCours] = useActionState(action, {})
  const sesClients = membre.clients === 1 ? 'Son client revient' : `Ses ${membre.clients} clients reviennent`
  return (
    <>
      <h1>Retirer {membre.nom} ?</h1>
      <form action={envoyer}>
        {Object.entries(champs ?? {}).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <input type="hidden" name="membre" value={membre.id} />
        <p className="sous">
          {tu ? 'Son accès à l’espace de l’agence est supprimé.' : 'Son accès à votre espace est supprimé.'}
          {membre.clients > 0 ? ` ${sesClients} à ${proprietaire}.` : ''}
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="corbeille" />
            Retirer de l’équipe
          </button>
        </div>
      </form>
    </>
  )
}

// Changer le project manager d'un client : le propriétaire de l'agence ou un de ses project managers.
export function FormConfierClient({
  action,
  client,
  choix,
  actuel,
  retour,
}: {
  action: ActionSimple
  client: { id: string; nom: string }
  // value vide : le propriétaire de l'agence.
  choix: { value: string; label: string }[]
  actuel: string
  retour: string
}) {
  const [etat, envoyer, enCours] = useActionState(action, {})
  return (
    <>
      <div>
        <h1>Changer le project manager</h1>
        <p className="sous">{client.nom}</p>
      </div>
      <form action={envoyer}>
        <input type="hidden" name="client_id" value={client.id} />
        <div className="rangee">
          <div className="champ">
            <label htmlFor="pm">Confié à</label>
            <select id="pm" name="pm" className="choix" defaultValue={etat.valeurs?.pm ?? actuel}>
              {choix.map((c) => (
                <option key={c.value || 'proprietaire'} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Enregistrer
          </button>
        </div>
      </form>
    </>
  )
}
