'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { changerMotDePasse, choisirMotDePasse, demanderMotDePasse, seConnecter } from '@/app/(acces)/actions'
import { Message } from './ui'

export function FormConnexion() {
  const [etat, action, enCours] = useActionState(seConnecter, {})
  return (
    <form action={action} className="acces-form">
      <div className="champ haut">
        <label htmlFor="email">Adresse e-mail</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="nom@entreprise.com"
          defaultValue={etat.valeurs?.email}
          required
        />
      </div>
      <div className="champ haut">
        <div className="ligne entre">
          <label htmlFor="mdp" className="etiquette">
            Mot de passe
          </label>
          <Link href="/mot-de-passe-oublie" className="lien-rouge">
            Mot de passe oublié ?
          </Link>
        </div>
        <input id="mdp" name="mdp" type="password" autoComplete="current-password" placeholder="Votre mot de passe" required />
      </div>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      <button type="submit" className="btn principal large haut" disabled={enCours}>
        Se connecter
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
          <path d="M7 17L17 7M9 7h8v8" />
        </svg>
      </button>
    </form>
  )
}

export function FormMotDePasseOublie() {
  const [etat, action, enCours] = useActionState(demanderMotDePasse, {})
  return (
    <form action={action} className="acces-form">
      <div className="champ haut">
        <label htmlFor="email">Adresse e-mail</label>
        <input id="email" name="email" type="email" autoComplete="username" placeholder="nom@exemple.com" required />
      </div>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      {etat.ok && <Message genre="ok">{etat.ok}</Message>}
      <button type="submit" className="btn principal large haut" disabled={enCours}>
        Recevoir le lien
      </button>
      <Link href="/connexion" className="lien-rouge">
        Revenir à la connexion
      </Link>
    </form>
  )
}

export function FormNouveauMotDePasse() {
  const [etat, action, enCours] = useActionState(changerMotDePasse, {})
  return (
    <form action={action} className="acces-form">
      <div className="champ haut">
        <label htmlFor="mdp">Nouveau mot de passe</label>
        <input
          id="mdp"
          name="mdp"
          type="password"
          autoComplete="new-password"
          placeholder="8 caractères au minimum"
          minLength={8}
          required
        />
      </div>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      <button type="submit" className="btn principal large haut" disabled={enCours}>
        Enregistrer le mot de passe
      </button>
    </form>
  )
}

// Première connexion d'un client : il choisit son mot de passe.
export function FormBienvenue() {
  const [etat, action, enCours] = useActionState(choisirMotDePasse, {})
  return (
    <form action={action} className="acces-form">
      <div className="champ haut">
        <label htmlFor="mdp">Mot de passe</label>
        <input id="mdp" name="mdp" type="password" autoComplete="new-password" placeholder="8 caractères au minimum" minLength={8} required />
      </div>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      <button type="submit" className="btn principal large haut" disabled={enCours}>
        Ouvrir mon espace
      </button>
    </form>
  )
}
