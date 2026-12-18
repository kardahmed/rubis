'use client'

// La fenêtre « C'est fait » du client (maquette validée le 18/12/2026, proposition 4) : son message, ses fichiers (téléversés
// dans son dossier Drive, ou un lien), puis « Marquer comme fait ». Je suis prévenu, et je peux rouvrir la tâche.
import Link from 'next/link'
import { useActionState } from 'react'
import { marquerFait } from '@/app/(espace)/espace/projets-actions'
import { Televerser } from './Televerser'
import { Icone, Message, classeBouton } from './ui'

const dateFr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

export function FormFait({ clientId, projet, tache }: { clientId: string; projet: { id: string; nom: string }; tache: { id: string; titre: string; date: string; fait: boolean } }) {
  const [etat, action, enCours] = useActionState(marquerFait, {})
  const retour = `/espace/projets/${projet.id}`
  return (
    <>
      <div className="pile" style={{ gap: 2 }}>
        <h1 id="titre">{tache.titre}</h1>
        <p className="sous">
          {projet.nom}, pour le {dateFr(tache.date)}
        </p>
      </div>
      <form action={action}>
        <input type="hidden" name="tache" value={tache.id} />
        <input type="hidden" name="projet" value={projet.id} />
        <div className="champ plein">
          <label htmlFor="reponse">Votre message</label>
          <textarea id="reponse" name="reponse" className="saisie" rows={3} maxLength={2000} defaultValue={etat.valeurs?.reponse ?? ''} />
        </div>
        <Televerser id="fichiers" nom="fichiers" valeur={etat.valeurs?.fichiers ?? ''} client={clientId} libelle={`${projet.nom} - ${tache.titre}`} label="Fichiers" vous libre />
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={retour} className={classeBouton()} scroll={false}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || tache.fait}>
            <Icone nom="coche" />
            Marquer comme fait
          </button>
        </div>
      </form>
    </>
  )
}
