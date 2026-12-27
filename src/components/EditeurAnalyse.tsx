'use client'

import { useState, type MouseEvent, type ReactNode } from 'react'
import { nombre } from '@/lib/format'
import { NOM_PARTIE, attendus, type AudienceTest, type CoutMoyen, type Partie, type Reco } from '@/lib/rapport-analyse-base'
import { Icone } from './ui'

// L'onglet « Rapport » de la fiche (maquette validée le 27/12/2026) : trois vues sans quitter la page, « Le rapport » (ce que
// le client reçoit), « Analyse » et « Recommandations » (le brouillon de Nigrou, à corriger). Les deux dernières sont un seul
// formulaire : changer de vue ne perd rien de ce qui est tapé, et « Valider pour le client » envoie tout.

export type Vue = 'rapport' | 'analyse' | 'recos'
export type Editeur = {
  action: (f: FormData) => void | Promise<void>
  caches: Record<string, string>
  parties: Partie[]
  recos: Reco[]
  test: AudienceTest[]
  coutMoyen: CoutMoyen | null
}

const lignes = (t: string, par = 60) => Math.max(2, Math.ceil(t.length / par))
const lireMontant = (v: string) => {
  const n = Math.round(Number(v.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')))
  return Number.isFinite(n) && n > 0 ? n : 0
}

const Doute = ({ nombres }: { nombres?: string[] }) =>
  nombres && nombres.length > 0 ? (
    <span className="analyse-doute">
      <Icone nom="alerte" taille={14} />
      {nombres.length > 1 ? 'Chiffres que Rubis n’a pas retrouvés' : 'Chiffre que Rubis n’a pas retrouvé'} dans tes données : {nombres.join(' ; ')}
    </span>
  ) : null

function TableTest({ test, coutMoyen }: { test: AudienceTest[]; coutMoyen: CoutMoyen | null }) {
  const [budgets, setBudgets] = useState(() => test.map((a) => nombre(a.budget)))
  const montants = budgets.map(lireMontant)
  const prevus = montants.map((b) => attendus(b, coutMoyen))
  const total = montants.reduce((s, b) => s + b, 0)
  const totalPrevu = prevus.every((x) => x !== null) ? prevus.reduce((s, x) => s + (x ?? 0), 0) : null
  const resultats = coutMoyen?.resultats ?? 'résultats'
  const titre = `${resultats.charAt(0).toUpperCase()}${resultats.slice(1)} ${/^(conversations|vues|visites|installations|réponses|interactions|inscriptions|conversions|personnes|impressions)/.test(resultats) ? 'attendues' : 'attendus'}`
  if (test.length === 0) return null
  return (
    <section className="pile">
      <div className="ligne entre" style={{ flexWrap: 'wrap', gap: 8 }}>
        <h2>{test.length > 1 ? `Les ${test.length} audiences à tester` : 'L’audience à tester'}</h2>
        {coutMoyen && (
          <span className="sous">
            {titre} au coût moyen de vos {resultats}, {nombre(coutMoyen.valeur)}&nbsp;DA{coutMoyen.mille ? ' pour 1 000' : ''}. Le test donne le vrai coût de ces {resultats}.
          </span>
        )}
      </div>
      <div className="tableau bloc">
        <table style={{ minWidth: 900 }}>
          <thead>
            <tr>
              <th scope="col">Audience à tester</th>
              <th scope="col" style={{ width: 180 }}>
                Plateforme
              </th>
              <th scope="col" className="num" style={{ width: 220 }}>
                Budget
              </th>
              <th scope="col" className="num" style={{ width: 170 }}>
                {titre}
              </th>
            </tr>
          </thead>
          <tbody>
            {test.map((a, i) => (
              <tr key={i}>
                <td>
                  <input className="saisie" name={`aud_nom_${i}`} aria-label={`Audience ${i + 1}`} defaultValue={a.nom} maxLength={100} />
                </td>
                <td>
                  <select className="choix" name={`aud_plateforme_${i}`} aria-label={`Plateforme de l’audience ${i + 1}`} defaultValue={a.plateforme}>
                    <option>Meta</option>
                    <option>TikTok</option>
                  </select>
                </td>
                <td>
                  <div className="unite" style={{ maxWidth: 190, marginLeft: 'auto' }}>
                    <input
                      name={`aud_budget_${i}`}
                      aria-label={`Budget de l’audience ${i + 1}`}
                      inputMode="numeric"
                      value={budgets[i]}
                      onChange={(e) => setBudgets((b) => b.map((x, k) => (k === i ? e.target.value : x)))}
                      style={{ flex: 1, minWidth: 0, height: 42, padding: '0 6px 0 14px', border: 0, background: 'transparent', outline: 'none', textAlign: 'right' }}
                    />
                    <span>DA</span>
                  </div>
                </td>
                <td className="num fort">{prevus[i] === null ? '—' : `≈\u00a0${nombre(prevus[i] as number)}`}</td>
              </tr>
            ))}
            {test.length > 1 && (
              <tr>
                <td className="fort">Total</td>
                <td />
                <td className="num fort">{nombre(total)}&nbsp;DA</td>
                <td className="num fort">{totalPrevu === null ? '—' : `≈\u00a0${nombre(totalPrevu)}`}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function OngletsRapport({
  initiale,
  liens,
  apercu,
  actions,
  etat,
  editeur,
}: {
  initiale: Vue
  liens: Record<Vue, string>
  apercu: ReactNode
  actions: ReactNode
  etat: ReactNode
  editeur: Editeur | null
}) {
  const [vue, setVue] = useState<Vue>(editeur || initiale === 'rapport' ? initiale : 'rapport')
  const aller = (v: Vue) => (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    setVue(v)
    window.history.replaceState(window.history.state, '', liens[v])
  }
  const onglets: [Vue, string, number | null][] = [['rapport', 'Le rapport', null], ...(editeur ? ([['analyse', 'Analyse', editeur.parties.length], ['recos', 'Recommandations', editeur.recos.length]] as [Vue, string, number][]) : [])]
  return (
    <>
      <div className="pile" style={{ gap: 10 }}>
        <div className="ligne entre" style={{ flexWrap: 'wrap', gap: 12 }}>
          <nav className="onglets controle" aria-label="Rapport" style={{ alignSelf: 'flex-start' }}>
            {onglets.map(([v, nom, k]) => (
              <a key={v} href={liens[v]} aria-current={vue === v ? 'true' : undefined} onClick={aller(v)}>
                {nom}
                {k !== null && <span>{k}</span>}
              </a>
            ))}
          </nav>
          <div className="ligne" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            {actions}
          </div>
        </div>
        {etat}
      </div>
      <div hidden={vue !== 'rapport'}>{apercu}</div>
      {editeur && (
        <form id="va-form" action={editeur.action}>
          {Object.entries(editeur.caches).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <div hidden={vue !== 'analyse'}>
            <div className="va-grille">
              {editeur.parties.map((p) => (
                <section key={p.cle} className="bloc va-partie">
                  <div className="champ">
                    <label htmlFor={`titre_${p.cle}`}>{NOM_PARTIE[p.cle]}</label>
                    <textarea id={`titre_${p.cle}`} name={`titre_${p.cle}`} className="saisie basse va-titre" rows={lignes(p.titre, 58)} defaultValue={p.titre} maxLength={200} />
                  </div>
                  <textarea name={`detail_${p.cle}`} aria-label={`${NOM_PARTIE[p.cle]}, le détail`} className="saisie" rows={lignes(p.detail)} defaultValue={p.detail} maxLength={800} />
                  <Doute nombres={p.a_verifier} />
                </section>
              ))}
            </div>
          </div>
          <div hidden={vue !== 'recos'} className="va-recos">
            <div className="pile" style={{ gap: 12 }}>
              {editeur.recos.map((r, i) => (
                <section key={i} className="bloc va-reco">
                  <span className="va-num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <div className="pile" style={{ gap: 10 }}>
                    <input className="saisie" name={`reco_titre_${i}`} aria-label={`Recommandation ${i + 1}`} defaultValue={r.titre} maxLength={160} />
                    <textarea className="saisie basse" name={`reco_pourquoi_${i}`} aria-label={`Recommandation ${i + 1}, pourquoi`} rows={lignes(r.pourquoi, 130)} defaultValue={r.pourquoi} maxLength={600} />
                    <Doute nombres={r.a_verifier} />
                  </div>
                </section>
              ))}
              <TableTest test={editeur.test} coutMoyen={editeur.coutMoyen} />
            </div>
          </div>
        </form>
      )}
    </>
  )
}
