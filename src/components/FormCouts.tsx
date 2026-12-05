'use client'

import { useActionState } from 'react'
import { enregistrerCouts } from '@/app/(app)/ads/actions'
import { OBJECTIFS, OBJECTIFS_CAMPAGNE, coutReel, partiesObjectif, ecartCout, ecrireCout, trouverObjectif, uniteCout } from '@/lib/ads'
import type { CoutsReels } from '@/lib/donnees'
import type { ComptePub, CoutPeriode } from '@/lib/types'
import { Icone, Message, classeBouton } from './ui'

// Mes coûts de la période : un coût par compte et par objectif, pour le trimestre en cours.
// À côté, le coût réel constaté sur les campagnes de ce compte. Un champ vidé supprime le coût. La dernière ligne en ajoute un.
export function FormCouts({ comptes, couts, reels, trimestre }: { comptes: ComptePub[]; couts: CoutPeriode[]; reels: CoutsReels; trimestre: string }) {
  const [etat, action, enCours] = useActionState(enregistrerCouts, {})
  const compte = (id: string) => comptes.find((c) => c.id === id)
  const ouverts = comptes.filter((c) => !c.ferme_le)
  return (
    <form action={action} className="pile">
      <input type="hidden" name="trimestre" value={trimestre} />
      <div className="tableau bloc">
        <table style={{ minWidth: 900 }}>
          <thead>
            <tr>
              <th scope="col">Compte</th>
              <th scope="col">Objectif de performance</th>
              <th scope="col" className="num">
                Coût de la période, réglé par toi
              </th>
              <th scope="col" className="num">
                Coût réel constaté
              </th>
              <th scope="col" className="num">
                Écart
              </th>
            </tr>
          </thead>
          <tbody>
            {couts.map((c) => {
              const constate = reels[`${c.compte_id}|${c.objectif}`]
              const reel = constate ? coutReel(constate.depense, constate.resultat, Boolean(trouverObjectif(c.objectif)?.cpm)) : null
              const ecart = reel === null ? null : ecartCout(reel, c.cout)
              return (
              <tr key={c.id}>
                <td>
                  <div className="deux-lignes">
                    <span className="fort">{compte(c.compte_id)?.nom ?? 'Compte supprimé'}</span>
                    <span className="petit">{compte(c.compte_id)?.devise}</span>
                  </div>
                </td>
                <td>
                  <div className="deux-lignes">
                    <span className="fort">{partiesObjectif(c.objectif).performance || c.objectif}</span>
                    {partiesObjectif(c.objectif).performance && <span className="petit">{partiesObjectif(c.objectif).campagne}</span>}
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
                <td className="num">{reel === null ? <span className="sous">—</span> : `${ecrireCout(reel)}\u00A0$`}</td>
                <td className="num" style={ecart?.endsWith('plus cher') ? { color: 'var(--sombre)', fontWeight: 600 } : ecart?.endsWith('moins cher') ? { color: 'var(--vert)', fontWeight: 600 } : undefined}>
                  {ecart ?? <span className="sous">—</span>}
                </td>
              </tr>
              )
            })}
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
                  {OBJECTIFS_CAMPAGNE.map((g) => (
                    <optgroup key={g.nom} label={g.nom}>
                      {OBJECTIFS.filter((o) => partiesObjectif(o.nom).campagne === g.nom).map((o) => (
                        <option key={o.nom} value={o.nom}>
                          {partiesObjectif(o.nom).performance} ({uniteCout(o).toLowerCase()})
                        </option>
                      ))}
                    </optgroup>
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
              <td />
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Le coût réglé sert au plan média : il donne l’objectif calculé de chaque campagne. Un champ vidé supprime le coût.</span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Le coût réel vient des résultats importés ce trimestre pour les campagnes de ce compte, en dollars au taux du compte.</span>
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
