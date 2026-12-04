'use client'

import { useActionState } from 'react'
import { enregistrerPartenaires } from '@/app/(app)/clients/espace-actions'
import { CE_QUI_EST_PARTAGE, partenaireDe, type Partenaires } from '@/lib/acces'
import { PLATEFORMES } from '@/lib/ads'
import { Champ, Icone, Message, classeBouton } from './ui'

// Mes identifiants de partenaire et les étapes que le client suit pour partager ses accès, plateforme par plateforme.
export function FormPartenaires({ partenaires }: { partenaires: Partenaires }) {
  const [etat, action, enCours] = useActionState(enregistrerPartenaires, {})
  return (
    <form action={action} className="pile">
      {PLATEFORMES.map((p, i) => {
        const reglage = partenaireDe(partenaires, p)
        return (
          <section key={p} className="bloc pile" style={{ padding: 18 }}>
            <div className="deux-lignes">
              <span className="fort">{p}</span>
              <span className="petit">{CE_QUI_EST_PARTAGE[p] ?? ''}</span>
            </div>
            <div className="rangee">
              <Champ id={`id-${i}`} label="Ton identifiant de partenaire" maxLength={120} autoComplete="off" defaultValue={etat.valeurs?.[`id-${i}`] ?? reglage.id} />
            </div>
            <div className="champ">
              <label htmlFor={`etapes-${i}`}>Étapes montrées au client, une par ligne</label>
              <textarea id={`etapes-${i}`} name={`etapes-${i}`} className="saisie" rows={4} maxLength={2400} defaultValue={etat.valeurs?.[`etapes-${i}`] ?? reglage.etapes} />
            </div>
          </section>
        )
      })}
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Dans une étape, écris {'{id}'} là où ton identifiant doit apparaître : le client le voit avec un bouton « Copier ».</span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Les étapes de départ sont des modèles : relis-les avec l’écran réel de chaque plateforme avant d’inviter un client.</span>
      </p>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      {etat.ok && <Message genre="ok">{etat.ok}</Message>}
      <div className="actions">
        <button type="submit" className={classeBouton('principal')} disabled={enCours}>
          <Icone nom="coche" />
          Enregistrer
        </button>
      </div>
    </form>
  )
}
