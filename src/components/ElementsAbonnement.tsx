'use client'

import { enDevise, lireCentimes } from '@/lib/format'
import type { Devise, Frais } from '@/lib/types'
import { Icone, classeBouton } from './ui'

// Élément refacturé : lié à un de mes frais (l'achat vient de là) ou saisi à la main.
// Prix client vide = achat + frais de transaction + marge (réglés dans Mes informations).
export type ElementRefacture = { cle: number; nom: string; frais_id: string; devise: Devise; cout: string; prix: string }
export type Reglages = { transaction: number; marge: number }

const parAn = (f: Frais) => (f.rythme === 'mensuel' ? f.montant * 12 : f.montant)
const arrondi = (n: number) => Math.round(n * 100) / 100

export function calculer(l: ElementRefacture, frais: Frais[], r: Reglages) {
  const lie = frais.find((f) => f.id === l.frais_id)
  const devise = lie ? lie.devise : l.devise
  const achat = lie ? parAn(lie) : lireCentimes(l.cout)
  // Frais de transaction : sur les achats payés en dollars.
  const transaction = devise === 'USD' ? arrondi((achat * r.transaction) / 100) : 0
  const auto = l.prix.trim() === ''
  const prix = auto ? arrondi(achat + transaction + (achat * r.marge) / 100) : lireCentimes(l.prix)
  return { devise, achat, transaction, prix, auto, marge: arrondi(prix - achat - transaction) }
}

export function TableElementsAbonnement({
  lignes,
  modifier,
  ajouter,
  frais,
  reglages,
}: {
  lignes: ElementRefacture[]
  modifier: (lignes: ElementRefacture[]) => void
  ajouter: () => void
  frais: Frais[]
  reglages: Reglages
}) {
  const changer = (cle: number, champs: Partial<ElementRefacture>) => modifier(lignes.map((x) => (x.cle === cle ? { ...x, ...champs } : x)))

  return (
    <>
      {lignes.length > 0 && (
        <div className="tableau serre bloc">
          <table style={{ minWidth: 1100 }}>
            <thead>
              <tr>
                <th scope="col">Élément</th>
                <th scope="col" style={{ width: 230 }}>
                  Acheté dans Mes frais
                </th>
                <th scope="col" style={{ width: 100 }}>
                  Devise
                </th>
                <th scope="col" className="num" style={{ width: 150 }}>
                  Achat par an
                </th>
                <th scope="col" className="num" style={{ width: 170 }}>
                  Prix client par an
                </th>
                <th scope="col" className="num" style={{ width: 130 }}>
                  Marge
                </th>
                <th scope="col" aria-label="Retirer" style={{ width: 60 }} />
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => {
                const c = calculer(l, frais, reglages)
                const lie = !!l.frais_id
                return (
                  <tr key={l.cle}>
                    <td>
                      <input
                        className="saisie"
                        style={{ minWidth: 200 }}
                        aria-label="Élément"
                        placeholder="Hébergement, nom de domaine, boîtes e-mail…"
                        value={l.nom}
                        maxLength={120}
                        onChange={(e) => changer(l.cle, { nom: e.target.value })}
                      />
                    </td>
                    <td>
                      <select
                        className="choix"
                        aria-label={`Acheté dans Mes frais, ${l.nom || 'élément'}`}
                        value={l.frais_id}
                        onChange={(e) => {
                          const f = frais.find((x) => x.id === e.target.value)
                          changer(l.cle, { frais_id: e.target.value, ...(f && !l.nom ? { nom: f.nom } : {}), ...(f ? { devise: f.devise } : {}) })
                        }}
                      >
                        <option value="">Aucun, saisi à la main</option>
                        {frais.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.nom} · {enDevise(f.montant, f.devise)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        className="choix"
                        aria-label={`Devise, ${l.nom || 'élément'}`}
                        value={c.devise}
                        disabled={lie}
                        onChange={(e) => changer(l.cle, { devise: e.target.value === 'USD' ? 'USD' : 'DZD' })}
                      >
                        <option value="DZD">DA</option>
                        <option value="USD">$</option>
                      </select>
                    </td>
                    <td>
                      {lie ? (
                        <div className="num" style={{ padding: '0 12px' }}>
                          {enDevise(c.achat, c.devise)}
                        </div>
                      ) : (
                        <input
                          className="saisie droite"
                          aria-label={`Achat par an, ${l.nom || 'élément'}`}
                          inputMode="decimal"
                          value={l.cout}
                          onChange={(e) => changer(l.cle, { cout: e.target.value })}
                        />
                      )}
                    </td>
                    <td>
                      <input
                        className="saisie droite"
                        aria-label={`Prix client par an, ${l.nom || 'élément'}`}
                        inputMode="decimal"
                        placeholder={`Auto : ${enDevise(c.auto ? c.prix : c.achat + c.transaction + (c.achat * reglages.marge) / 100, c.devise)}`}
                        value={l.prix}
                        onChange={(e) => changer(l.cle, { prix: e.target.value })}
                      />
                    </td>
                    <td className="num marge">{enDevise(c.marge, c.devise)}</td>
                    <td>
                      <button type="button" className="btn-icone" aria-label={`Retirer ${l.nom || 'cet élément'}`} onClick={() => modifier(lignes.filter((x) => x.cle !== l.cle))}>
                        <Icone nom="croix" />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="note">
        Prix client vide : achat + frais de transaction sur les dollars ({String(reglages.transaction).replace('.', ',')} %) + marge ({String(reglages.marge).replace('.', ',')} %),
        réglés dans Mes informations.
      </p>
      <div>
        <button type="button" className={classeBouton()} onClick={ajouter}>
          <Icone nom="plus" />
          Ajouter un élément annuel
        </button>
      </div>
    </>
  )
}
