'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { dupliquerPlan } from '@/app/(app)/ads/actions'
import { Icone, Message, classeBouton } from './ui'

// Fenêtre « Dupliquer ce plan » : copie les campagnes d'un budget vers un autre budget ouvert.
export function FormDupliquer({ source, sous, budgets, retour }: { source: string; sous: string; budgets: { id: string; label: string }[]; retour: string }) {
  const [etat, action, enCours] = useActionState(dupliquerPlan, {})
  return (
    <>
      <div>
        <h1>Dupliquer ce plan</h1>
        <p className="sous">{sous}</p>
      </div>
      {budgets.length === 0 ? (
        <>
          <p className="sous">Tu n’as pas d’autre budget ouvert. Crée d’abord le bon de commande ou le budget où copier ce plan.</p>
          <div className="actions">
            <Link href={retour} className={classeBouton()}>
              Fermer
            </Link>
          </div>
        </>
      ) : (
        <form action={action} className="pile">
          <input type="hidden" name="source" value={source} />
          <div className="champ">
            <label htmlFor="arrivee">Vers quel budget ?</label>
            <select id="arrivee" name="arrivee" className="choix" defaultValue={etat.valeurs?.arrivee ?? ''} required>
              <option value="">Choisir un budget ouvert</option>
              {budgets.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>Les campagnes sont copiées « À lancer », avec leurs ad sets et leurs ads, sans dates ni résultats.</span>
          </p>
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>Chaque campagne garde sa part du budget : ses montants suivent le vrai budget pub du budget choisi, sans dépasser ce qui lui reste à répartir.</span>
          </p>
          <p className="remarque">
            <Icone nom="info" taille={16} />
            <span>Chez un autre client, les créatifs repassent « À fournir ».</span>
          </p>
          {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
          <div className="actions">
            <Link href={retour} className={classeBouton()}>
              Annuler
            </Link>
            <button type="submit" className={classeBouton('principal')} disabled={enCours}>
              <Icone nom="copier" />
              Dupliquer le plan
            </button>
          </div>
        </form>
      )}
    </>
  )
}
