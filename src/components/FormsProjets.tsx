'use client'

// Les fenêtres des projets : nouveau projet, renommer, et le projet d'une facture. Maquette validée le 05/12/2026.
import Link from 'next/link'
import { useActionState } from 'react'
import { changerProjetFactureLlc } from '@/app/(app)/llc/factures/actions'
import { changerProjetFacture, creerProjet, renommerProjet } from '@/app/(app)/projets/actions'
import type { Projet } from '@/lib/projets'
import { ANeuf } from './ANeuf'
import { Champ, Icone, Message, classeBouton } from './ui'

function Actions({ retour, label, enCours, icone = 'coche' }: { retour: string; label: string; enCours: boolean; icone?: 'coche' | 'plus' }) {
  return (
    <div className="actions">
      <Link href={retour} className={classeBouton()}>
        Annuler
      </Link>
      <button type="submit" className={classeBouton('principal')} disabled={enCours}>
        <Icone nom={icone} />
        {label}
      </button>
    </div>
  )
}

// La liste des projets, l'agence d'abord : pour la facture, la refacturation, les sorties et les abonnements payés.
export function ChoixProjet({ projets, valeur, surChoix, id = 'projet_id' }: { projets: Projet[]; valeur?: string; surChoix?: (v: string) => void; id?: string }) {
  return (
    <div className="champ">
      <label htmlFor={id}>Projet</label>
      <select
        id={id}
        name={id}
        className="choix"
        {...(surChoix ? { value: valeur, onChange: (e: { target: { value: string } }) => surChoix(e.target.value) } : { defaultValue: valeur ?? projets.find((p) => p.agence)?.id })}
      >
        {projets.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nom}
          </option>
        ))}
      </select>
    </div>
  )
}

function FormulaireNouveau({ base }: { base: string }) {
  const [etat, action, enCours] = useActionState(creerProjet, {})
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Nouveau projet</h1>
        <p className="sous">Un projet à suivre à part : ce qu’il fait rentrer, ce qu’il coûte.</p>
      </div>
      <form action={action}>
        <input type="hidden" name="base" value={base} />
        <div className="rangee">
          <Champ id="nom" label="Nom du projet" taille="plein" defaultValue={etat.valeurs?.nom} maxLength={80} required />
        </div>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Ensuite, choisis-le sur tes factures et sur tes sorties.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={base} label="Créer le projet" enCours={enCours} icone="plus" />
      </form>
    </>
  )
}
// `base` : la page des projets d'où elle s'ouvre (auto-entreprise ou LLC), pour y revenir.
export function FormNouveauProjet({ base = '/projets' }: { base?: string }) {
  return (
    <ANeuf>
      <FormulaireNouveau base={base} />
    </ANeuf>
  )
}

export function FormRenommerProjet({ projet, base = '/projets' }: { projet: Projet; base?: string }) {
  const [etat, action, enCours] = useActionState(renommerProjet, {})
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Renommer le projet</h1>
        <p className="sous">{projet.nom}</p>
      </div>
      <form action={action}>
        <input type="hidden" name="id" value={projet.id} />
        <input type="hidden" name="base" value={base} />
        <div className="rangee">
          <Champ id="nom" label="Nom du projet" taille="plein" defaultValue={etat.valeurs?.nom ?? projet.nom} maxLength={80} required />
        </div>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={`${base}/${projet.id}`} label="Renommer" enCours={enCours} />
      </form>
    </>
  )
}

export function FormProjetFacture({ facture, projets, projetId, llc }: { facture: { id: string; numero: string; client_nom: string }; projets: Projet[]; projetId: string; llc?: boolean }) {
  const [etat, action, enCours] = useActionState(llc ? changerProjetFactureLlc : changerProjetFacture, {})
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">Projet de la facture</h1>
        <p className="sous">
          Facture {facture.numero}, {facture.client_nom}
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name="facture_id" value={facture.id} />
        <div className="rangee">
          <ChoixProjet projets={projets} valeur={etat.valeurs?.projet_id ?? projetId} />
        </div>
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>Ses paiements vont à ce projet. C’est un repère pour toi : rien ne change sur la facture.</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <Actions retour={`${llc ? '/llc' : ''}/factures/${facture.id}`} label="Enregistrer" enCours={enCours} />
      </form>
    </>
  )
}
