'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { creerBonDeCommande, demanderCampagne } from '@/app/(espace)/espace/actions'
import { Champ, Icone, Message, classeBouton } from './ui'

// Fenêtre « Nouveau bon de commande » d'une entreprise : le budget seulement. Son agence l'accepte, puis il s'ouvre.
export function FormBonDeCommande() {
  const [etat, action, enCours] = useActionState(creerBonDeCommande, {})
  return (
    <>
      <div>
        <h1>Nouveau bon de commande</h1>
        <p className="sous">Vous indiquez votre budget. Votre agence l’accepte, puis il s’ouvre.</p>
      </div>
      <form action={action}>
        <div className="rangee">
          <Champ id="budget" label="Budget publicitaire" taille="moyen" droite unite="DA" inputMode="numeric" maxLength={14} defaultValue={etat.valeurs?.budget ?? ''} required />
        </div>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Un bon de commande ne contient que le budget. Les campagnes s’y lient ensuite, une par une.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href="/espace/ads" className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="envoi" />
            Envoyer à votre agence
          </button>
        </div>
      </form>
    </>
  )
}

// Fenêtre « Demander une campagne » : l'entreprise écrit ce qu'elle veut, son agence prépare le plan média.
export function FormDemande() {
  const [etat, action, enCours] = useActionState(demanderCampagne, {})
  return (
    <>
      <div>
        <h1>Demander une campagne</h1>
        <p className="sous">Décrivez ce que vous voulez obtenir. Votre agence prépare le plan média.</p>
      </div>
      <form action={action}>
        <div className="champ">
          <label htmlFor="texte">Votre demande</label>
          <textarea id="texte" name="texte" className="saisie" rows={5} maxLength={1000} defaultValue={etat.valeurs?.texte ?? ''} required />
        </div>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Par exemple : le produit ou l’offre, la ville, la période, et ce que vous attendez (des appels, des ventes, de la visibilité).</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href="/espace/ads" className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="envoi" />
            Envoyer à votre agence
          </button>
        </div>
      </form>
    </>
  )
}
