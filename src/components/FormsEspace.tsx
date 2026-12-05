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

// Fenêtre « Demander une campagne » : l'entreprise dit ce qu'elle veut, champ par champ. Son agence prépare le plan média.
export function FormDemande({ plateformes, objectifs, zones, budgets }: { plateformes: string[]; objectifs: string[]; zones: string[]; budgets: { id: string; label: string }[] }) {
  const [etat, action, enCours] = useActionState(demanderCampagne, {})
  const v = etat.valeurs ?? {}
  return (
    <>
      <div>
        <h1>Demander une campagne</h1>
        <p className="sous">Dites ce que vous voulez obtenir. Votre agence prépare le plan média, puis vous voyez la campagne dans « Ads ».</p>
      </div>
      <form action={action}>
        <div className="rangee">
          <div className="champ">
            <label htmlFor="plateforme">Plateforme</label>
            <select id="plateforme" name="plateforme" className="choix" defaultValue={v.plateforme ?? plateformes[0] ?? ''} required>
              {plateformes.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </div>
          <div className="champ">
            <label htmlFor="objectif">Objectif</label>
            <select id="objectif" name="objectif" className="choix" defaultValue={v.objectif ?? ''} required>
              <option value="">Choisir</option>
              {objectifs.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="rangee">
          <div className="champ">
            <label htmlFor="zone">Zone</label>
            <input id="zone" name="zone" className="saisie" list="zones" maxLength={120} placeholder="Alger, Blida" defaultValue={v.zone ?? ''} required />
            <datalist id="zones">
              {zones.map((z) => (
                <option key={z} value={z} />
              ))}
            </datalist>
          </div>
          <Champ id="budget" label="Budget souhaité" droite unite="DA" inputMode="numeric" maxLength={14} defaultValue={v.budget ?? ''} />
        </div>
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
        <div className="rangee">
          <Champ id="debut" label="Début souhaité" type="date" defaultValue={v.debut ?? ''} />
          <Champ id="fin" label="Fin prévue" type="date" defaultValue={v.fin ?? ''} />
        </div>
        <div className="rangee">
          <Champ id="lien" label="Lien de destination" placeholder="Site, ou numéro WhatsApp" maxLength={300} defaultValue={v.lien ?? ''} />
          <Champ id="drive" label="Vos visuels (lien Drive)" placeholder="https://drive.google.com/…" maxLength={300} defaultValue={v.drive ?? ''} />
        </div>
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
