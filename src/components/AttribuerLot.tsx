'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Fragment, useState, useTransition } from 'react'
import { attribuerEnLot, attribuerEnLotInterne } from '@/app/(app)/ads/actions'
import type { GroupeLot, LigneLot } from '@/lib/attribution-lot'
import { nombre, usd } from '@/lib/format'
import { Icone, classeBouton } from './ui'

// Attribuer en lot (ligne 10, maquette validée le 15/12/2026) : les campagnes non attribuées, rangées par client et par bon de
// commande. Les groupes « Prêt » sont cochés d'avance ; on vérifie, on corrige le budget réservé, puis on valide tout d'un coup.

type Bilan = { faites: number; problemes: string[]; interne: boolean }

const TONS: Record<GroupeLot['etat'], string> = { pret: 'ok', creer: 'attention', choisir: 'neutre', bloque: 'neutre' }
const ecrire = (n: number) => n.toFixed(2).replace('.', ',')
const lire = (v: string) => {
  const n = Number(v.replace(/[\s  $]/g, '').replace(',', '.'))
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}
const s = (n: number) => (n > 1 ? 's' : '')
// Un groupe long se replie après quelques lignes : « et 12 autres campagnes du même bon de commande ».
const VISIBLES = 4

export function AttribuerLot({ groupes, periode }: { groupes: GroupeLot[]; periode: string }) {
  const [bilan, setBilan] = useState<Bilan | null>(null)
  const total = groupes.reduce((n, g) => n + g.lignes.length, 0)
  const n = (etat: GroupeLot['etat'], badge?: string) => groupes.filter((g) => g.etat === etat && (!badge || g.badge === badge)).reduce((x, g) => x + g.lignes.length, 0)
  // Un client en mode « Bon de commande » attend son bon ; un client en mode « Payé d'avance », son budget.
  const bons = n('creer', 'Bon de commande à créer')
  const avances = n('creer') - bons
  // Dès que la liste change (une attribution, un bon de commande créé), les cases repartent de ce que Rubis propose.
  const signature = groupes.map((g) => `${g.cle}:${g.etat}:${g.budget}:${g.lignes.map((l) => l.id).join(',')}`).join('|')
  return (
    <section className="bloc lot">
      <div className="lot-tete">
        <b>
          {total === 0 ? `Aucune campagne non attribuée ${periode}` : `${nombre(total)} campagne${s(total)} non attribuée${s(total)} ${periode}`}
        </b>
        {n('pret') > 0 && (
          <span className="creatif-badge ok">
            {n('pret')} prête{s(n('pret'))}
          </span>
        )}
        {bons > 0 && <span className="creatif-badge attention">{bons} avec un bon de commande à créer</span>}
        {avances > 0 && <span className="creatif-badge attention">{avances} avec un budget à ajouter</span>}
        {n('choisir') > 0 && <span className="creatif-badge">{n('choisir')} à choisir</span>}
        {n('bloque') > 0 && <span className="creatif-badge">{n('bloque')} sans bon de commande ouvert</span>}
      </div>
      {bilan && (
        <div className={`lot-bilan${bilan.problemes.length ? ' alerte' : ''}`} role="status">
          {bilan.faites > 0 && (
            <b>
              {bilan.faites} campagne{s(bilan.faites)} attribuée{s(bilan.faites)}
              {bilan.interne ? ' à toi (interne)' : ''}.
            </b>
          )}
          {bilan.problemes.map((p, i) => (
            <span key={i}>{p}</span>
          ))}
        </div>
      )}
      {total === 0 ? (
        <p className="sous lot-vide">Tout est rangé : chaque campagne qui a diffusé a son bon de commande, ou elle est à toi.</p>
      ) : (
        <Tableau key={signature} groupes={groupes} dire={setBilan} />
      )}
    </section>
  )
}

function Tableau({ groupes, dire }: { groupes: GroupeLot[]; dire: (b: Bilan | null) => void }) {
  const router = useRouter()
  const [coches, setCoches] = useState(() => new Set(groupes.filter((g) => g.etat === 'pret').flatMap((g) => g.lignes.map((l) => l.id))))
  const [montants, setMontants] = useState(() => new Map(groupes.flatMap((g) => g.lignes.map((l) => [l.id, l.depense === null ? '' : ecrire(l.depense)] as const))))
  // Le bon de commande choisi pour un groupe ; dans « À choisir », celui de chaque campagne.
  const [duGroupe, setDuGroupe] = useState(() => new Map<string, string>())
  const [deLaLigne, setDeLaLigne] = useState(() => new Map<string, string>())
  const [deplies, setDeplies] = useState(() => new Set<string>())
  const [enCours, demarrer] = useTransition()

  const general = (g: GroupeLot) => g.cle === 'choisir'
  const budgetDuGroupe = (g: GroupeLot) => duGroupe.get(g.cle) ?? g.budget
  const budgetDe = (g: GroupeLot, l: LigneLot) => (general(g) ? (deLaLigne.get(l.id) ?? '') : budgetDuGroupe(g))
  const cocher = (ids: string[], on: boolean) =>
    setCoches((avant) => {
      const apres = new Set(avant)
      for (const id of ids) {
        if (on) apres.add(id)
        else apres.delete(id)
      }
      return apres
    })

  const cochees = groupes.flatMap((g) => g.lignes.filter((l) => coches.has(l.id)).map((l) => ({ l, budget: budgetDe(g, l), montant: lire(montants.get(l.id) ?? '') })))
  // Le budget réservé ne compte que pour une campagne qui a son bon de commande.
  const reserve = cochees.reduce((x, c) => x + (c.budget ? c.montant : 0), 0)
  // Ce qui empêche d'attribuer, dit avant d'envoyer : les mêmes règles qu'à l'attribution d'une seule campagne.
  const parBudget = new Map<string, number>()
  for (const c of cochees) if (c.budget) parBudget.set(c.budget, (parBudget.get(c.budget) ?? 0) + c.montant)
  const bons = new Map(groupes.flatMap((g) => g.budgets.map((b) => [b.id, b] as const)))
  const blocages = [
    cochees.some((c) => !c.budget) ? 'Choisis un bon de commande pour chaque campagne cochée, ou décoche-la.' : '',
    cochees.some((c) => c.budget && c.montant <= 0) ? 'Saisis le budget réservé de chaque campagne cochée.' : '',
    cochees.some((c) => c.budget && c.l.depense !== null && c.montant > 0 && c.montant + 0.005 < c.l.depense) ? 'Un budget réservé est sous la dépense de sa campagne.' : '',
    ...[...parBudget].flatMap(([id, somme]) => {
      const b = bons.get(id)
      return b && somme > b.reste + 0.005 ? [`${b.court} : ${usd(somme)} réservés, il reste ${usd(Math.max(b.reste, 0))}.`] : []
    }),
  ].filter(Boolean)

  const envoyer = (interne: boolean) =>
    demarrer(async () => {
      dire(null)
      const envoi = interne ? attribuerEnLotInterne(cochees.map((c) => c.l.id)) : attribuerEnLot(cochees.map((c) => ({ meta: c.l.id, budget: c.budget, montant: c.montant })))
      const r = await envoi.catch(() => ({ faites: 0, problemes: ['Rubis n’a pas pu enregistrer. Réessaie.'] }))
      dire({ ...r, interne })
      if (r.faites > 0) router.refresh()
    })

  return (
    <>
      <div className="tableau">
        <table className="lot-table">
          <thead>
            <tr>
              <th scope="col" style={{ width: 44 }}>
                <span className="hors-ecran">Cocher</span>
              </th>
              <th scope="col">Campagne chez Meta</th>
              <th scope="col">Ce que Rubis a lu</th>
              <th scope="col">Trouvé dans</th>
              <th scope="col" className="num">
                Dépensé
              </th>
              <th scope="col" className="num">
                Budget réservé
              </th>
            </tr>
          </thead>
          <tbody>
            {groupes.map((g) => {
              const ouvert = deplies.has(g.cle) || g.lignes.length <= VISIBLES + 1
              const visibles = ouvert ? g.lignes : g.lignes.slice(0, VISIBLES)
              const choisi = budgetDuGroupe(g)
              // Sans bon de commande, les campagnes d'un groupe attendent : rien à cocher.
              const attend = !general(g) && !choisi
              return (
                <Fragment key={g.cle}>
                  <tr className="ligne-groupe">
                    <td colSpan={6}>
                      <div className="lot-groupe">
                        <span className="lot-titre">
                          <b>{g.titre}</b>
                          <span className="petit">{g.sous}</span>
                          <span className={`creatif-badge ${TONS[g.etat]}`}>{general(g) ? `${g.lignes.length} campagne${s(g.lignes.length)}` : g.badge}</span>
                        </span>
                        <span className="lot-actions">
                          {!general(g) && g.etat === 'choisir' && (
                            <select
                              className="choix lot-choix"
                              value={choisi}
                              onChange={(e) => {
                                setDuGroupe((m) => new Map(m).set(g.cle, e.target.value))
                                // Le bon de commande choisi, ses campagnes se cochent ; sans choix, elles se décochent.
                                cocher(g.lignes.map((l) => l.id), !!e.target.value)
                              }}
                              aria-label={`Bon de commande pour ${g.titre}`}
                            >
                              <option value="">Choisir un bon de commande</option>
                              {g.budgets.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.nom}
                                </option>
                              ))}
                            </select>
                          )}
                          {g.creer && (
                            <Link href={g.creer.href} className="lien-rouge lot-creer">
                              {g.creer.label}
                              <Icone nom="droite" taille={14} />
                            </Link>
                          )}
                        </span>
                      </div>
                    </td>
                  </tr>
                  {visibles.map((l) => {
                    const on = coches.has(l.id)
                    const bon = budgetDe(g, l)
                    return (
                      <tr key={l.id}>
                        <td>
                          <button type="button" className={`buying-case lot-case${on ? ' on' : ''}`} role="checkbox" aria-checked={on} aria-label={`Cocher ${l.nom}`} disabled={attend} onClick={() => cocher([l.id], !on)}>
                            {on && (
                              <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
                                <path d="M2.5 6.2l2.3 2.3 4.7-5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            )}
                          </button>
                        </td>
                        <td>
                          <div className="deux-lignes">
                            <b style={{ overflowWrap: 'anywhere' }}>{l.nom}</b>
                            {l.note && <span className="petit">{l.note}</span>}
                          </div>
                        </td>
                        <td>
                          {general(g) ? (
                            g.budgets.length > 0 ? (
                              <select
                                className="choix lot-choix"
                                value={bon}
                                onChange={(e) => {
                                  setDeLaLigne((m) => new Map(m).set(l.id, e.target.value))
                                  if (e.target.value) cocher([l.id], true)
                                }}
                                aria-label={`Client et bon de commande pour ${l.nom}`}
                              >
                                <option value="">Choisir un client</option>
                                {g.budgets.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.nom}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="petit">Aucun bon de commande ouvert</span>
                            )
                          ) : (
                            <span style={{ whiteSpace: 'nowrap' }}>{l.lu || g.titre}</span>
                          )}
                        </td>
                        <td>
                          <span className="lot-source">{l.source}</span>
                        </td>
                        <td className="num">{l.depenseDite}</td>
                        <td className="num">
                          {bon ? (
                            <span className={`lot-montant${on ? '' : ' gris'}`}>
                              <input type="text" inputMode="decimal" maxLength={14} value={montants.get(l.id) ?? ''} onChange={(e) => setMontants((m) => new Map(m).set(l.id, e.target.value))} disabled={!on} aria-label={`Budget réservé pour ${l.nom}, en dollars`} />
                              <span aria-hidden="true">$</span>
                            </span>
                          ) : (
                            <span className="lot-montant gris">{general(g) || l.depense === null ? '—' : usd(l.depense)}</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                  {!ouvert && (
                    <tr>
                      <td colSpan={6}>
                        <button type="button" className="lot-autres" onClick={() => setDeplies((d) => new Set(d).add(g.cle))}>
                          et {nombre(g.lignes.length - VISIBLES)} autres campagnes {g.autres}
                        </button>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="lot-pied">
        <span>
          <b>
            {cochees.length} campagne{s(cochees.length)} cochée{s(cochees.length)}
          </b>{' '}
          · {usd(reserve)} réservés
          {cochees.length > 0 && blocages.length > 0 && <span className="lot-blocage">{blocages[0]}</span>}
        </span>
        <span className="ligne" style={{ gap: 10 }}>
          <button type="button" className={classeBouton()} disabled={enCours || cochees.length === 0} onClick={() => envoyer(true)}>
            À moi (interne)
          </button>
          <button type="button" className={classeBouton('principal')} disabled={enCours || cochees.length === 0 || blocages.length > 0} onClick={() => envoyer(false)}>
            {enCours ? 'Attribution…' : cochees.length > 1 ? `Attribuer les ${cochees.length} campagnes` : cochees.length === 1 ? 'Attribuer la campagne' : 'Attribuer'}
          </button>
        </span>
      </div>
    </>
  )
}
