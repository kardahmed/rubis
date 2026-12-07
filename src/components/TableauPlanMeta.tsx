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
  // La campagne (et l'ad set) de la ligne : cocher une campagne ne montre que ses ad sets et ses ads, comme dans Meta.
  parent?: string
  parentAdset?: string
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
    <span className={`allume-meta${on ? ' on' : ''}${ligne.basculer ? '' : ' inactif'}`} role="switch" aria-checked={on} aria-label={on ? 'Allumée : mettre en pause' : 'En pause : allumer'}>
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
  const [coches, setCoches] = useState<Record<string, string[]>>({ campagnes: [], adsets: [], ads: [] })
  const base = onglets.find((x) => x.cle === actif) ?? onglets[0]
  if (!base) return null
  // Comme dans Meta : les campagnes cochées filtrent les ad sets, les ad sets cochés filtrent les ads.
  const filtre = (x: OngletPlan): LignePlan[] => {
    if (x.cle === 'adsets' && coches.campagnes.length) return x.lignes.filter((l) => l.parent && coches.campagnes.includes(l.parent))
    if (x.cle === 'ads' && coches.adsets.length) return x.lignes.filter((l) => l.parentAdset && coches.adsets.includes(l.parentAdset))
    if (x.cle === 'ads' && coches.campagnes.length) return x.lignes.filter((l) => l.parent && coches.campagnes.includes(l.parent))
    return x.lignes
  }
  const o = { ...base, lignes: filtre(base) }
  const nomOnglet = (x: OngletPlan) => {
    if (x.cle === 'adsets' && coches.campagnes.length) return `Ad sets pour ${coches.campagnes.length} campagne${coches.campagnes.length > 1 ? 's' : ''}`
    if (x.cle === 'ads' && coches.adsets.length) return `Ads pour ${coches.adsets.length} ad set${coches.adsets.length > 1 ? 's' : ''}`
    if (x.cle === 'ads' && coches.campagnes.length) return `Ads pour ${coches.campagnes.length} campagne${coches.campagnes.length > 1 ? 's' : ''}`
    return x.nom
  }
  const lesMiennes = coches[o.cle] ?? []
  const basculerCoche = (id: string) => setCoches((c) => ({ ...c, [o.cle]: (c[o.cle] ?? []).includes(id) ? (c[o.cle] ?? []).filter((x) => x !== id) : [...(c[o.cle] ?? []), id] }))
  const toutes = o.lignes.length > 0 && o.lignes.every((l) => lesMiennes.includes(l.id))
  const niveau = o.cle === 'campagnes' ? 'Campagne' : o.cle === 'adsets' ? 'Ad set' : 'Ad'
  return (
    <div className="plan-meta">
      <div role="tablist" className="plan-meta-onglets">
        {onglets.map((x) => (
          <span key={x.cle} className={`onglet${x.cle === o.cle ? ' actif' : ''}`}>
            <button type="button" role="tab" aria-selected={x.cle === o.cle} onClick={() => setActif(x.cle)}>
              {nomOnglet(x)}
              {filtre(x).length > 0 && <span className="compte">{filtre(x).length}</span>}
            </button>
            {(coches[x.cle] ?? []).length > 0 && (
              <button type="button" className="coche-pastille" onClick={() => setCoches((c) => ({ ...c, [x.cle]: [] }))} aria-label="Tout décocher">
                {(coches[x.cle] ?? []).length} sélectionné{(coches[x.cle] ?? []).length > 1 ? 's' : ''} ✕
              </button>
            )}
          </span>
        ))}
      </div>
      <div className="tableau plan-meta-table">
        <table style={{ minWidth: 1680 }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: 44 }}>
                <input type="checkbox" className="coche" aria-label="Tout cocher" checked={toutes} onChange={() => setCoches((c) => ({ ...c, [o.cle]: toutes ? [] : o.lignes.map((l) => l.id) }))} />
              </th>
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
                <td colSpan={15} className="sous">
                  Rien ici pour l’instant.
                </td>
              </tr>
            ) : (
              o.lignes.map((l) => (
                <tr key={l.id} className={lesMiennes.includes(l.id) ? 'coche-ligne' : undefined}>
                  <td>
                    <input type="checkbox" className="coche" aria-label={`Cocher ${l.nom}`} checked={lesMiennes.includes(l.id)} onChange={() => basculerCoche(l.id)} />
                  </td>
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
