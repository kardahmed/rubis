'use client'

import { da, lireMontant } from '@/lib/format'
import { Icone, classeBouton } from './ui'

// Éléments annuels (hébergement, nom de domaine, boîtes e-mail…) : prix client, coût et marge par an.
export type ElementSaisi = { cle: number; nom: string; prix: string; cout: string }

export function TableElements({
  lignes,
  modifier,
  ajouter,
}: {
  lignes: ElementSaisi[]
  modifier: (lignes: ElementSaisi[]) => void
  ajouter: () => void
}) {
  const changer = (cle: number, champ: 'nom' | 'prix' | 'cout', valeur: string) =>
    modifier(lignes.map((x) => (x.cle === cle ? { ...x, [champ]: valeur } : x)))
  const totalPrix = lignes.reduce((a, l) => a + lireMontant(l.prix), 0)
  const totalCout = lignes.reduce((a, l) => a + lireMontant(l.cout), 0)

  return (
    <>
      {lignes.length > 0 && (
        <div className="tableau serre bloc">
          <table style={{ minWidth: 820 }}>
            <thead>
              <tr>
                <th scope="col">Élément</th>
                <th scope="col" className="num" style={{ width: 210 }}>
                  Prix client par an (DA)
                </th>
                <th scope="col" className="num" style={{ width: 190 }}>
                  Coût par an (DA)
                </th>
                <th scope="col" className="num" style={{ width: 150 }}>
                  Marge par an
                </th>
                <th scope="col" aria-label="Retirer" style={{ width: 60 }} />
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.cle}>
                  <td>
                    <input
                      className="saisie"
                      style={{ minWidth: 220 }}
                      aria-label="Élément"
                      placeholder="Hébergement, nom de domaine, boîtes e-mail…"
                      value={l.nom}
                      maxLength={120}
                      onChange={(e) => changer(l.cle, 'nom', e.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className="saisie droite"
                      aria-label={`Prix client par an, ${l.nom || 'élément'}`}
                      inputMode="numeric"
                      value={l.prix}
                      onChange={(e) => changer(l.cle, 'prix', e.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className="saisie droite"
                      aria-label={`Coût par an, ${l.nom || 'élément'}`}
                      inputMode="numeric"
                      value={l.cout}
                      onChange={(e) => changer(l.cle, 'cout', e.target.value)}
                    />
                  </td>
                  <td className="num marge">{da(lireMontant(l.prix) - lireMontant(l.cout))}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-icone"
                      aria-label={`Retirer ${l.nom || 'cet élément'}`}
                      onClick={() => modifier(lignes.filter((x) => x.cle !== l.cle))}
                    >
                      <Icone nom="croix" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total par an</td>
                <td className="num">{da(totalPrix)}</td>
                <td className="num">{da(totalCout)}</td>
                <td className="num marge">{da(totalPrix - totalCout)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <div>
        <button type="button" className={classeBouton()} onClick={ajouter}>
          <Icone nom="plus" />
          Ajouter un élément annuel
        </button>
      </div>
    </>
  )
}
