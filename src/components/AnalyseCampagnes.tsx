'use client'

import { Fragment, useState } from 'react'
import { estimer, type Analyse } from '@/lib/analyse-campagnes'
import { da, lireMontant, nombre } from '@/lib/format'

// L'onglet « Analyse » des campagnes d'un client (maquette validée le 25/12/2026) : le coût total des campagnes affichées,
// chaque mesure qu'elles ont obtenue, son coût moyen, et « Estimer pour » : un budget tapé, ce qu'il devrait obtenir à ces
// coûts. Les chiffres arrivent du serveur ; seule l'estimation se calcule ici, à chaque chiffre tapé.

const pluriel = (n: number, mot: string) => `${nombre(n)} ${mot}${n > 1 ? 's' : ''}`
const aDroite = (haut: string, bas: string) => (
  <div className="deux-lignes" style={{ alignItems: 'flex-end' }}>
    <span className="fort">{haut}</span>
    <span className="petit">{bas}</span>
  </div>
)

export function AnalyseCampagnes({ analyse }: { analyse: Analyse }) {
  const [saisie, setSaisie] = useState(nombre(1_000_000))
  const budget = lireMontant(saisie)
  if (analyse.familles.length === 0) return <p className="sous">Pas encore de chiffres pour ces campagnes.</p>
  return (
    <div className="bloc an-bloc">
      <div className="an-tete">
        <div className="deux-lignes">
          <span className="an-total">Coût total : {da(analyse.cout)}</span>
          <span className="petit">{pluriel(analyse.campagnes, 'campagne')}, commission comprise</span>
        </div>
        <label className="an-estimer">
          <span>Estimer pour</span>
          <span className="an-montant">
            <input
              type="text"
              inputMode="numeric"
              value={saisie}
              maxLength={16}
              onChange={(e) => {
                const n = lireMontant(e.target.value)
                setSaisie(n > 0 ? nombre(n) : '')
              }}
              aria-label="Budget à estimer, en dinars"
            />
            <span aria-hidden="true">DA</span>
          </span>
        </label>
      </div>
      <div className="tableau an-cadre" role="region" aria-label="Analyse des campagnes" tabIndex={0}>
        <table style={{ width: '100%', minWidth: 640 }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: '40%' }}>
                Mesure
              </th>
              <th scope="col" className="num" style={{ width: '16%' }}>
                Obtenu
              </th>
              <th scope="col" className="num" style={{ width: '22%' }}>
                Coût moyen
              </th>
              <th scope="col" className="num" style={{ width: '22%' }}>
                {budget > 0 ? `Pour ${da(budget)}` : 'Estimation'}
              </th>
            </tr>
          </thead>
          <tbody>
            {analyse.familles.map((f) => (
              <Fragment key={f.nom}>
                <tr className="ligne-groupe">
                  <td colSpan={4}>
                    <b>{f.nom}</b>
                  </td>
                </tr>
                {f.lignes.map((l) => (
                  <tr key={l.cle}>
                    <td>
                      <div className="deux-lignes">
                        <span className="fort">{l.nom}</span>
                        <span className="petit">{l.detail}</span>
                      </div>
                    </td>
                    <td className="num">{nombre(l.obtenu)}</td>
                    <td className="num">{aDroite(l.coutMoyen, l.par)}</td>
                    <td className="num">{aDroite(estimer(l.obtenu, analyse.cout, budget), l.unite)}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
