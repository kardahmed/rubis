'use client'

import { useActionState } from 'react'
import { enregistrerCouts } from '@/app/(app)/ads/actions'
import { OBJECTIFS, ecrireCout, trouverObjectif, uniteCout } from '@/lib/ads'
import type { ComptePub, CoutPeriode } from '@/lib/types'
import { Icone, Message, classeBouton } from './ui'

// Mes coûts de la période : un coût par compte et par objectif, pour le trimestre en cours.
// Un champ vidé supprime le coût. La dernière ligne en ajoute un.
export function FormCouts({ comptes, couts, trimestre }: { comptes: ComptePub[]; couts: CoutPeriode[]; trimestre: string }) {
  const [etat, action, enCours] = useActionState(enregistrerCouts, {})
  const compte = (id: string) => comptes.find((c) => c.id === id)
  const ouverts = comptes.filter((c) => !c.ferme_le)
  return (
    <form action={action} className="pile">
      <input type="hidden" name="trimestre" value={trimestre} />
      <div className="tableau bloc">
        <table style={{ minWidth: 720 }}>
          <thead>
            <tr>
              <th scope="col">Compte</th>
              <th scope="col">Objectif</th>
              <th scope="col" className="num">
                Coût de la période, réglé par toi
              </th>
            </tr>
          </thead>
          <tbody>
            {couts.map((c) => (
              <tr key={c.id}>
                <td>
                  <div className="deux-lignes">
                    <span className="fort">{compte(c.compte_id)?.nom ?? 'Compte supprimé'}</span>
                    <span className="petit">{compte(c.compte_id)?.devise}</span>
                  </div>
                </td>
                <td>
                  <div className="deux-lignes">
                    <span className="fort">{c.objectif}</span>
                    <span className="petit">{uniteCout(trouverObjectif(c.objectif))}</span>
                  </div>
                </td>
                <td className="num">
                  <span className="ligne" style={{ justifyContent: 'flex-end', gap: 8, flexWrap: 'nowrap' }}>
                    <input
                      name={`cout-${c.id}`}
                      aria-label={`Coût réglé, ${compte(c.compte_id)?.nom ?? ''}, ${c.objectif}`}
                      className="saisie droite"
                      style={{ width: 130 }}
                      inputMode="decimal"
                      maxLength={12}
                      defaultValue={etat.valeurs?.[`cout-${c.id}`] ?? ecrireCout(c.cout)}
                    />
                    <span className="sous">$</span>
                  </span>
                </td>
              </tr>
            ))}
            <tr>
              <td>
                <select name="nouveau_compte" aria-label="Compte du coût à ajouter" className="choix" defaultValue={etat.valeurs?.nouveau_compte ?? ''}>
                  <option value="">Ajouter : compte</option>
                  {ouverts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nom}, {c.plateforme}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <select name="nouveau_objectif" aria-label="Objectif du coût à ajouter" className="choix" defaultValue={etat.valeurs?.nouveau_objectif ?? ''}>
                  <option value="">Objectif</option>
                  {OBJECTIFS.map((o) => (
                    <option key={o.nom} value={o.nom}>
                      {o.nom} ({uniteCout(o).toLowerCase()})
                    </option>
                  ))}
                </select>
              </td>
              <td className="num">
                <span className="ligne" style={{ justifyContent: 'flex-end', gap: 8, flexWrap: 'nowrap' }}>
                  <input name="nouveau_cout" aria-label="Coût à ajouter" className="saisie droite"
                      style={{ width: 130 }} inputMode="decimal" maxLength={12} defaultValue={etat.valeurs?.nouveau_cout ?? ''} />
                  <span className="sous">$</span>
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Le coût réglé sert au plan média : il donne l’objectif calculé de chaque campagne. Un champ vidé supprime le coût.</span>
      </p>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      {etat.ok && <Message genre="ok">{etat.ok}</Message>}
      <div className="actions">
        <button type="submit" className={classeBouton('principal')} disabled={enCours || comptes.length === 0}>
          <Icone nom="coche" />
          Enregistrer les coûts
        </button>
      </div>
    </form>
  )
}
