'use client'

import { useState } from 'react'
import type { OngletResultats } from '@/lib/espace-resultats'
import { Pastille } from './pastilles'
import { Tuiles } from './ui'

// « Vos résultats » en onglets (maquette validée le 24/12/2026), comme la carte de la même page : Objectifs (le résultat de
// chaque objectif, ouvert par défaut), puis un onglet par plateforme. Une seule rangée de tuiles à l'écran. Un seul onglet :
// pas de barre d'onglets.
export function ResultatsOnglets({ titre, onglets }: { titre: string; onglets: OngletResultats[] }) {
  const [choisi, setChoisi] = useState(onglets[0]?.cle ?? '')
  const courant = onglets.find((o) => o.cle === choisi) ?? onglets[0]
  if (!courant) return null
  const avecOnglets = onglets.length > 1
  return (
    <section className="pile" aria-labelledby="vos-resultats">
      <div className="carte-tete">
        <h2 id="vos-resultats">Vos résultats</h2>
        <Pastille genre="discret" icone="calendrier">
          {titre}
        </Pastille>
        {avecOnglets && (
          <div className="carte-outils">
            <div className="onglets controle sv-onglets" role="tablist" aria-label="Vos résultats">
              {onglets.map((o) => (
                <button
                  key={o.cle}
                  type="button"
                  role="tab"
                  id={`vos-resultats-${o.cle}`}
                  aria-selected={o.cle === courant.cle}
                  aria-controls="vos-resultats-tuiles"
                  onClick={() => setChoisi(o.cle)}
                >
                  {o.nom}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      <div id="vos-resultats-tuiles" role={avecOnglets ? 'tabpanel' : undefined} aria-labelledby={avecOnglets ? `vos-resultats-${courant.cle}` : undefined}>
        <Tuiles chiffres={courant.chiffres} />
      </div>
    </section>
  )
}
