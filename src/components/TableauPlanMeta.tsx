'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'

// Le plan d'un bon de commande présenté comme le gestionnaire de pubs de Meta : trois onglets, un interrupteur par ligne,
// les colonnes de Meta, puis l'objectif calculé et l'écart de Rubis, et une ligne de total. Couleurs de Rubis.

export type Cellule = { dit: ReactNode; dessous?: ReactNode }
export type LignePlan = {
  id: string
  allume: boolean | null
  // Où mène l'interrupteur (la fenêtre d'actions, qui confirme) ; vide : pas encore sur Meta.
  basculer: string | null
  nom: string
  lien: string
  sous: string[]
  liens: { label: string; href: string; externe?: boolean }[]
  diffusion: { label: string; ton: string }
  resultats: Cellule
  cout: Cellule
  budget: Cellule
  depense: Cellule
  impressions: string
  couverture: string
  repetition: string
  fin: string
  modifie: Cellule
  objectif: Cellule
  ecart: ReactNode
}
export type OngletPlan = { cle: string; nom: string; lignes: LignePlan[]; total: { label: string; resultats: Cellule; cout: Cellule; depense: Cellule; impressions: Cellule; couverture: Cellule; repetition: Cellule; objectif: Cellule } | null }

const TONS: Record<string, string> = { ok: 'var(--vert)', attention: '#c98a12', alerte: 'var(--sombre)', neutre: 'var(--gris)', discret: '#c7c7cf' }
const Deux = ({ c, fort = true }: { c: Cellule; fort?: boolean }) => (
  <div className="deux-lignes" style={{ alignItems: 'inherit' }}>
    <span className={fort ? 'fort' : undefined}>{c.dit}</span>
    {c.dessous ? <span className="petit">{c.dessous}</span> : null}
  </div>
)

function Interrupteur({ ligne }: { ligne: LignePlan }) {
  const on = !!ligne.allume
  const rond = (
    <span className={`interrupteur${on ? ' on' : ''}${ligne.basculer ? '' : ' inactif'}`} role="switch" aria-checked={on} aria-label={on ? 'Allumée : mettre en pause' : 'En pause : allumer'}>
      <span />
    </span>
  )
  return ligne.basculer ? (
    <Link href={ligne.basculer} title={on ? 'Mettre en pause chez Meta' : 'Allumer chez Meta'}>
      {rond}
    </Link>
  ) : (
    <span title="Pas encore sur Meta">{rond}</span>
  )
}

export function TableauPlanMeta({ onglets, note }: { onglets: OngletPlan[]; note: string }) {
  const [actif, setActif] = useState(onglets[0]?.cle ?? '')
  const o = onglets.find((x) => x.cle === actif) ?? onglets[0]
  if (!o) return null
  const niveau = o.cle === 'campagnes' ? 'Campagne' : o.cle === 'adsets' ? 'Ad set' : 'Ad'
  return (
    <div className="plan-meta">
      <div role="tablist" className="plan-meta-onglets">
        {onglets.map((x) => (
          <button key={x.cle} type="button" role="tab" aria-selected={x.cle === o.cle} className={x.cle === o.cle ? 'actif' : undefined} onClick={() => setActif(x.cle)}>
            {x.nom}
            {x.lignes.length > 0 && <span className="compte">{x.lignes.length}</span>}
          </button>
        ))}
      </div>
      <div className="tableau plan-meta-table">
        <table style={{ minWidth: 1680 }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: 64 }}>
                <span className="hors-ecran">Allumée</span>
              </th>
              <th scope="col" style={{ minWidth: 300 }}>{niveau}</th>
              <th scope="col">Diffusion</th>
              <th scope="col" className="num">Résultats</th>
              <th scope="col" className="num">Coût par résultat</th>
              <th scope="col" className="num">Budget</th>
              <th scope="col" className="num">Montant dépensé</th>
              <th scope="col" className="num">Impressions</th>
              <th scope="col" className="num">Couverture</th>
              <th scope="col" className="num">Répétition</th>
              <th scope="col">Fin</th>
              <th scope="col">Dernière modification</th>
              <th scope="col" className="num">Objectif calculé</th>
              <th scope="col" className="num">Écart</th>
            </tr>
          </thead>
          <tbody>
            {o.lignes.length === 0 ? (
              <tr>
                <td colSpan={14} className="sous">
                  Rien ici pour l’instant.
                </td>
              </tr>
            ) : (
              o.lignes.map((l) => (
                <tr key={l.id}>
                  <td>
                    <Interrupteur ligne={l} />
                  </td>
                  <td>
                    <div className="deux-lignes" style={{ gap: 4 }}>
                      <Link href={l.lien} className="lien fort" style={{ overflowWrap: 'anywhere' }}>
                        {l.nom}
                      </Link>
                      {l.sous.map((s, i) => (
                        <span key={i} className="petit">
                          {s}
                        </span>
                      ))}
                      {l.liens.length > 0 && (
                        <span className="ligne" style={{ gap: 14, marginTop: 2 }}>
                          {l.liens.map((x) =>
                            x.externe ? (
                              <a key={x.label} href={x.href} target="_blank" rel="noreferrer" className="lien petit">
                                {x.label}
                              </a>
                            ) : (
                              <Link key={x.label} href={x.href} className="lien petit">
                                {x.label}
                              </Link>
                            ),
                          )}
                        </span>
                      )}
                    </div>
                  </td>
                  <td>
                    <span className="diffusion">
                      <span className="point" style={{ background: TONS[l.diffusion.ton] ?? TONS.discret }} />
                      {l.diffusion.label}
                    </span>
                  </td>
                  <td className="num"><Deux c={l.resultats} /></td>
                  <td className="num"><Deux c={l.cout} /></td>
                  <td className="num"><Deux c={l.budget} /></td>
                  <td className="num"><Deux c={l.depense} /></td>
                  <td className="num">{l.impressions}</td>
                  <td className="num">{l.couverture}</td>
                  <td className="num">{l.repetition}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{l.fin}</td>
                  <td style={{ whiteSpace: 'nowrap' }}><Deux c={l.modifie} /></td>
                  <td className="num"><Deux c={l.objectif} /></td>
                  <td className="num">{l.ecart}</td>
                </tr>
              ))
            )}
            {o.total && o.lignes.length > 0 && (
              <tr className="total">
                <td />
                <td className="fort">{o.total.label}</td>
                <td />
                <td className="num"><Deux c={o.total.resultats} /></td>
                <td className="num"><Deux c={o.total.cout} /></td>
                <td />
                <td className="num"><Deux c={o.total.depense} /></td>
                <td className="num"><Deux c={o.total.impressions} /></td>
                <td className="num"><Deux c={o.total.couverture} /></td>
                <td className="num"><Deux c={o.total.repetition} /></td>
                <td />
                <td />
                <td className="num"><Deux c={o.total.objectif} /></td>
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="ligne entre plan-meta-pied">
        <span>L’interrupteur ouvre la confirmation, puis allume ou met en pause chez Meta.</span>
        <span>{note}</span>
      </div>
    </div>
  )
}
