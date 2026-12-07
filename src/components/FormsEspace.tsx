'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { creerBonDeCommande, demanderCampagne } from '@/app/(espace)/espace/actions'
import { ChoixObjectif } from './ChoixObjectif'
import { ChoixZones } from './ChoixZones'
import { Televerser } from './Televerser'
import { Champ, Icone, Message, classeBouton } from './ui'

// Fenêtre « Nouveau bon de commande » d'une entreprise : le budget seulement. Son agence l'accepte, puis il s'ouvre.
// Une agence le crée pour un de ses clients (`client`).
export function FormBonDeCommande({ client }: { client?: { id: string; nom: string } }) {
  const [etat, action, enCours] = useActionState(creerBonDeCommande, {})
  return (
    <>
      <div>
        <h1>Nouveau bon de commande</h1>
        <p className="sous">{client ? `Pour ${client.nom}. Vous indiquez le budget. Votre agence l’accepte, puis il s’ouvre.` : 'Vous indiquez votre budget. Votre agence l’accepte, puis il s’ouvre.'}</p>
      </div>
      <form action={action}>
        {client && <input type="hidden" name="client_id" value={client.id} />}
        <div className="rangee">
          <Champ id="budget" label="Budget publicitaire" montant taille="moyen" droite unite="DA" inputMode="numeric" maxLength={14} defaultValue={etat.valeurs?.budget ?? ''} required />
        </div>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Un bon de commande ne contient que le budget. Les campagnes s’y lient ensuite, une par une.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={client ? `/espace/clients/${client.id}` : '/espace/ads'} className={classeBouton()}>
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

// Fenêtre « Demander une campagne » : l'entreprise dit ce qu'elle veut, champ par champ. Son agence prépare le plan média.
export function FormDemande({ plateformes, budgets, client }: { plateformes: string[]; budgets: { id: string; label: string }[]; client?: { id: string; nom: string } }) {
  const [etat, action, enCours] = useActionState(demanderCampagne, {})
  const v = etat.valeurs ?? {}
  return (
    <>
      <div>
        <h1>Demander une campagne</h1>
        <p className="sous">
          {client
            ? `Pour ${client.nom}. Dites ce que vous voulez obtenir : votre agence prépare le plan média, puis vous voyez la campagne sur la page de ce client.`
            : 'Dites ce que vous voulez obtenir. Votre agence prépare le plan média, puis vous voyez la campagne dans « Ads ».'}
        </p>
      </div>
      <form action={action}>
        {client && <input type="hidden" name="client_id" value={client.id} />}
        <div className="rangee">
          <div className="champ">
            <label htmlFor="plateforme">Plateforme</label>
            <select id="plateforme" name="plateforme" className="choix" defaultValue={v.plateforme ?? plateformes[0] ?? ''} required>
              {plateformes.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>
        <ChoixObjectif objectif={v.objectif ?? ''} lieu={v.lieu ?? ''} />
        <ChoixZones defaultValue={v.zone ?? ''} />
        <div className="rangee">
          <Champ id="budget" label="Budget souhaité" montant droite unite="DA" inputMode="numeric" maxLength={14} defaultValue={v.budget ?? ''} />
          {budgets.length > 0 && (
            <div className="champ">
              <label htmlFor="bc">Sur quel bon de commande</label>
              <select id="bc" name="bc_label" className="choix" defaultValue={v.bc_label ?? budgets[0].label}>
                {budgets.map((b) => (
                  <option key={b.id} value={b.label}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div className="rangee">
          <Champ id="debut" label="Début souhaité" type="date" defaultValue={v.debut ?? ''} />
          <Champ id="fin" label="Fin prévue" type="date" defaultValue={v.fin ?? ''} />
        </div>
        <div className="rangee">
          <Champ id="lien" label="Lien de destination" placeholder="Site, ou numéro WhatsApp" maxLength={300} defaultValue={v.lien ?? ''} />
        </div>
        <Televerser id="drive-lien" nom="drive" valeur={v.drive ?? ''} client={client?.id ?? null} libelle={`Demande de campagne du ${new Date().toLocaleDateString('fr-FR')}`} label="Vos visuels" vous libre />
        <div className="champ">
          <label htmlFor="texte">Précisions</label>
          <textarea id="texte" name="texte" className="saisie" rows={3} maxLength={600} placeholder="Le produit ou l’offre, la cible, ce qui compte pour vous." defaultValue={v.texte ?? ''} />
        </div>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>La date de fin est une date prévue : votre agence arrête la campagne avec vous.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={client ? `/espace/clients/${client.id}` : '/espace/demandes'} className={classeBouton()}>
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
