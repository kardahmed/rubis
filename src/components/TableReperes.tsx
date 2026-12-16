'use client'

import { useState, useTransition } from 'react'
import { enregistrerCoutRepere, prendreReperes } from '@/app/(app)/mes-informations/comptes-pub/reperes/actions'
import { nombre } from '@/lib/format'
import { MINIMUM, direCout, type Repere } from '@/lib/reperes'
import { classeBouton } from './ui'

// Repères maison (ligne 7, maquette validée le 15/12/2026) : mes vrais coûts passés, par objectif et par pays, et à droite
// « Ton coût du planning », que je règle moi-même ou que je prends des repères.

const ecrire = (n: number | undefined) => (n === undefined ? '' : direCout(n).replace(' $', ''))
const lire = (v: string) => {
  const n = Number(v.replace(/[\s  $]/g, '').replace(',', '.'))
  return v.trim() && Number.isFinite(n) && n > 0 ? n : null
}

export function TableReperes({ reperes, couts, seuls }: { reperes: Repere[]; couts: Record<string, number>; seuls: number }) {
  const [saisies, setSaisies] = useState(() => Object.fromEntries(reperes.map((r) => [r.cle, ecrire(couts[r.cle])])))
  const [gardes, setGardes] = useState(couts)
  const [message, setMessage] = useState<{ ton: 'ok' | 'alerte'; texte: string } | null>(null)
  const [enCours, demarrer] = useTransition()

  const garder = (cle: string) => {
    const cout = lire(saisies[cle] ?? '')
    // Rien n'a changé : rien à enregistrer.
    if ((cout ?? undefined) === gardes[cle] || (cout !== null && ecrire(cout) === ecrire(gardes[cle]))) return
    demarrer(async () => {
      const r = await enregistrerCoutRepere(cle, cout).catch(() => ({ erreur: 'Rubis n’a pas pu enregistrer. Réessaie.' }))
      if (r.erreur) return setMessage({ ton: 'alerte', texte: r.erreur })
      setGardes((g) => {
        const suite = { ...g }
        if (cout === null) delete suite[cle]
        else suite[cle] = cout
        return suite
      })
      setMessage({ ton: 'ok', texte: cout === null ? 'Coût effacé.' : 'Coût enregistré.' })
    })
  }
  const prendre = () =>
    demarrer(async () => {
      const r = await prendreReperes().catch(() => ({ erreur: 'Rubis n’a pas pu enregistrer. Réessaie.' }) as { couts?: Record<string, number>; erreur?: string })
      if (r.erreur || !r.couts) return setMessage({ ton: 'alerte', texte: r.erreur ?? 'Rubis n’a pas pu enregistrer. Réessaie.' })
      setGardes(r.couts)
      setSaisies((s) => ({ ...s, ...Object.fromEntries(reperes.filter((x) => r.couts![x.cle] !== undefined).map((x) => [x.cle, ecrire(r.couts![x.cle])])) }))
      setMessage({ ton: 'ok', texte: 'Tes coûts du planning suivent maintenant tes repères.' })
    })

  if (reperes.length === 0)
    return (
      <section className="bloc" style={{ padding: 20 }}>
        <p className="sous" style={{ margin: 0 }}>
          Aucun repère pour l’instant. Ils se calculent dès que Rubis a lu des campagnes qui ont dépensé et obtenu des résultats.
        </p>
      </section>
    )
  return (
    <section className="bloc reperes">
      <div className="tableau">
        <table style={{ minWidth: 1080 }}>
          <thead>
            <tr>
              <th scope="col">Objectif</th>
              <th scope="col">Pays</th>
              <th scope="col" className="num">
                Campagnes
              </th>
              <th scope="col" className="num">
                Dépensé
              </th>
              <th scope="col" className="num">
                CPM
              </th>
              <th scope="col" className="num">
                Bon : sous
              </th>
              <th scope="col" className="num">
                Normal
              </th>
              <th scope="col" className="num">
                Cher : au-dessus de
              </th>
              <th scope="col" className="num">
                Ton coût du planning
              </th>
            </tr>
          </thead>
          <tbody>
            {reperes.map((r) => (
              <tr key={r.cle}>
                <td>
                  <div className="deux-lignes">
                    <b>{r.objectif}</b>
                    <span className="petit">{r.unite}</span>
                  </div>
                </td>
                <td>{r.pays}</td>
                <td className="num">{nombre(r.n)}</td>
                <td className="num">{nombre(Math.round(r.depense))} $</td>
                <td className="num">{r.cpm === null ? '—' : direCout(r.cpm)}</td>
                {r.bon !== null && r.cher !== null ? (
                  <>
                    <td className="num reperes-bon">{direCout(r.bon)}</td>
                    <td className="num">
                      <b>
                        {ecrire(r.bon)} à {direCout(r.cher)}
                      </b>
                    </td>
                    <td className="num reperes-cher">{direCout(r.cher)}</td>
                  </>
                ) : (
                  <>
                    <td />
                    <td className="num">
                      <span className="sous">Pas assez de campagnes</span>
                    </td>
                    <td />
                  </>
                )}
                <td className="num">
                  <span className="lot-montant reperes-cout">
                    <input
                      type="text"
                      inputMode="decimal"
                      maxLength={12}
                      placeholder="À régler"
                      value={saisies[r.cle] ?? ''}
                      onChange={(e) => setSaisies((s) => ({ ...s, [r.cle]: e.target.value }))}
                      onBlur={() => garder(r.cle)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                      aria-label={`Ton coût du planning, ${r.objectif}, ${r.unite}, ${r.pays}, en dollars`}
                    />
                    <span aria-hidden="true">$</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="reperes-pied">
        <span className="petit">
          Bon : le quart le moins cher de tes campagnes passées. Cher : le quart le plus cher. Il faut au moins {MINIMUM} campagnes pour un repère. Les repères se recalculent à chaque lecture de Meta.
          {seuls > 0 && ` ${nombre(seuls)} autre${seuls > 1 ? 's' : ''} objectif${seuls > 1 ? 's' : ''} n’${seuls > 1 ? 'ont' : 'a'} qu’une campagne : ${seuls > 1 ? 'ils ne sont pas listés' : 'il n’est pas listé'}.`}
          {message && (
            <span className={`reperes-message ${message.ton}`} role="status">
              {message.texte}
            </span>
          )}
        </span>
        <button type="button" className={classeBouton()} disabled={enCours} onClick={prendre}>
          Prendre les repères comme coûts du planning
        </button>
      </div>
    </section>
  )
}
