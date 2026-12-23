// La partie Ads d'un projet (validée le 18/12/2026, avec les deux propositions) : le projet → son budget Ads (plan média,
// facture payée d'avance ou bon de commande) → les campagnes de ce budget (Media buying), pour tout voir au même endroit.
// Brief : ses objectifs chiffrés contre les résultats des campagnes. Stratégie créatives : les pubs qui diffusent chaque vidéo.
import Link from 'next/link'
import { avancement as avancementCampagne, coutReel, ETATS_CAMPAGNE, nomAd, trouverObjectif } from '@/lib/ads'
import { calculDe, consomme, nomBudget } from '@/lib/budgets'
import { lireBudget, listerCampagnes } from '@/lib/donnees'
import { lirePlanMeta } from '@/lib/donnees-plan-meta'
import { da, nombre, usd } from '@/lib/format'
import type { Mission, ObjectifMission } from '@/lib/missions'
import { createClient } from '@/lib/supabase/server'
import type { Budget, Campagne } from '@/lib/types'
import { Pastille } from './pastilles'
import type { PubLiee } from './Projets'
import { Icone } from './ui'

// Les résultats d'une campagne : leur genre (« messages », « appels », « personnes touchées »…), leur nombre, le dépensé.
type LigneCampagne = { c: Campagne; genre: string; resultat: number; depense: number; cpm: boolean }
const lignesDe = (campagnes: Campagne[]): LigneCampagne[] =>
  campagnes.map((c) => {
    const o = trouverObjectif(c.objectif)
    const a = avancementCampagne(c)
    return { c, genre: o?.resultats ?? 'résultats', resultat: a.resultat, depense: a.depense, cpm: Boolean(o?.cpm) }
  })

async function lireDuBudget(budgetId: string): Promise<{ budget: Budget; lignes: LigneCampagne[] } | null> {
  const [budget, campagnes] = await Promise.all([lireBudget(budgetId), listerCampagnes(budgetId)])
  if (!budget) return null
  return { budget, lignes: lignesDe(campagnes) }
}

const coutDit = (l: Pick<LigneCampagne, 'depense' | 'resultat' | 'cpm'>) => {
  const c = coutReel(l.depense, l.resultat, l.cpm)
  if (c === null) return '—'
  return l.cpm ? `CPM ${usd(c)}` : usd(c)
}

// ---------- Plan média lié ----------

export async function PlanMediaProjet({ budgetId, clientId }: { budgetId: string; clientId: string }) {
  const lu = await lireDuBudget(budgetId)
  if (!lu || lu.budget.client_id !== clientId) return null
  const { budget, lignes } = lu
  const calcul = calculDe(budget)
  const depense = Math.round(lignes.reduce((s, l) => s + l.depense, 0) * 100) / 100
  const reparti = Math.round(lignes.reduce((s, l) => s + l.c.budget_usd, 0) * 100) / 100
  const consommeDa = consomme(budget.budget, calcul.dollars, depense)
  const pct = budget.budget > 0 ? Math.round((100 * consommeDa) / budget.budget) : 0
  const ouvert = budget.etat === 'ouvert'
  const genres = new Set(lignes.filter((l) => l.resultat > 0 || l.c.objectif_calcule > 0).map((l) => l.genre))
  const unGenre = genres.size === 1 ? [...genres][0] : null
  const plusieurs = (
    <div className="deux-lignes">
      <span className="sous">—</span>
      <span className="petit">Plusieurs conversions</span>
    </div>
  )
  return (
    <section className="pile">
      <div className="ligne entre">
        <div className="ligne" style={{ gap: 10 }}>
          <h2>Plan média lié</h2>
          <span className="pj-lien">
            <Icone nom="facture" taille={15} />
            {nomBudget(budget)}
          </span>
          {ouvert ? (
            <Pastille genre="ok" icone="coche">
              Budget ouvert
            </Pastille>
          ) : (
            <Pastille genre="neutre" icone="coche">
              Budget terminé
            </Pastille>
          )}
        </div>
        <div className="ligne" style={{ gap: 8 }}>
          <Link className="pj-lien" href={`/clients/${clientId}/budgets/${budget.id}`}>
            <Icone nom="calendrier" taille={15} />
            Ouvrir dans Media planning
          </Link>
          <Link className="pj-lien" href={`/clients/${clientId}?onglet=ads`}>
            <Icone nom="megaphone" taille={15} />
            Ouvrir dans Media buying
          </Link>
        </div>
      </div>
      <div className="pj-chiffres">
        <div className="pj-chiffre">
          <span className="petit">Payé</span>
          <span className="pj-valeur">{da(budget.budget)}</span>
          <span className="petit">{usd(calcul.dollars)}</span>
        </div>
        <div className="pj-chiffre">
          <span className="petit">Consommé</span>
          <span className="pj-valeur">{da(consommeDa)}</span>
          <span className="petit">{usd(depense)}</span>
        </div>
        <div className="pj-chiffre">
          <span className="petit">Disponible</span>
          <span className="pj-valeur">{da(budget.budget - consommeDa)}</span>
          <span className="petit">{usd(Math.max(0, calcul.dollars - depense))}</span>
        </div>
        <div className="pj-chiffre">
          <span className="petit">Budget consommé</span>
          <span className="pj-valeur">{pct}&nbsp;%</span>
          <div className={`rythme-jauge${ouvert ? '' : ' fini'}`} style={{ marginTop: 6 }}>
            <i style={{ width: `${Math.min(100, pct)}%` }} />
          </div>
        </div>
      </div>
      {lignes.length === 0 ? (
        <p className="sous">Aucune campagne dans ce budget pour l’instant.</p>
      ) : (
        <div className="tableau bloc">
          <table>
            <thead>
              <tr>
                <th scope="col">Campagne</th>
                <th scope="col">Objectif</th>
                <th scope="col">Statut</th>
                <th scope="col" className="num">
                  Budget
                </th>
                <th scope="col" className="num">
                  Dépensé
                </th>
                <th scope="col" className="num">
                  Résultats
                </th>
                <th scope="col" className="num">
                  Objectif calculé
                </th>
                <th scope="col" className="num">
                  Coût par résultat
                </th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.c.id}>
                  <td>
                    <div className="deux-lignes">
                      <span className="fort">{l.c.nom}</span>
                      {l.c.zone && <span className="petit">{l.c.zone}</span>}
                    </div>
                  </td>
                  <td>
                    <Pastille genre="neutre" icone="megaphone">
                      {l.c.objectif}
                    </Pastille>
                  </td>
                  <td>
                    {l.c.etat === 'encours' ? (
                      <Pastille genre="ok" icone="coche">
                        {ETATS_CAMPAGNE[l.c.etat]}
                      </Pastille>
                    ) : (
                      <Pastille genre={l.c.etat === 'pause' ? 'attention' : 'neutre'} icone={l.c.etat === 'alancer' ? 'horloge' : 'coche'}>
                        {ETATS_CAMPAGNE[l.c.etat] ?? l.c.etat}
                      </Pastille>
                    )}
                  </td>
                  <td className="num">{usd(l.c.budget_usd)}</td>
                  <td className="num">{usd(l.depense)}</td>
                  <td className="num">
                    <div className="deux-lignes">
                      <span className="fort">{nombre(l.resultat)}</span>
                      <span className="petit">{l.genre}</span>
                    </div>
                  </td>
                  <td className="num">{l.c.objectif_calcule > 0 ? nombre(l.c.objectif_calcule) : <span className="sous">—</span>}</td>
                  <td className="num">{coutDit(l)}</td>
                </tr>
              ))}
              <tr className="total">
                <td className="fort">Total</td>
                <td />
                <td />
                <td className="num">
                  <div className="deux-lignes">
                    <span className="fort">{usd(reparti)}</span>
                    <span className="petit">Total</span>
                  </div>
                </td>
                <td className="num">
                  <div className="deux-lignes">
                    <span className="fort">{usd(depense)}</span>
                    <span className="petit">Total</span>
                  </div>
                </td>
                {unGenre ? (
                  <>
                    <td className="num">
                      <div className="deux-lignes">
                        <span className="fort">{nombre(lignes.reduce((s, l) => s + l.resultat, 0))}</span>
                        <span className="petit">{unGenre}</span>
                      </div>
                    </td>
                    <td className="num">{nombre(lignes.reduce((s, l) => s + l.c.objectif_calcule, 0))}</td>
                    <td className="num">{coutDit({ depense, resultat: lignes.reduce((s, l) => s + l.resultat, 0), cpm: lignes[0].cpm })}</td>
                  </>
                ) : (
                  // Plusieurs genres de résultats : « Plusieurs conversions » une seule fois, sous Résultats.
                  <>
                    <td className="num">{plusieurs}</td>
                    <td className="num">
                      <span className="sous">—</span>
                    </td>
                    <td className="num">
                      <span className="sous">—</span>
                    </td>
                  </>
                )}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

// ---------- Objectifs et résultats ----------

// Le résultat d'un objectif : le total des résultats de ce genre, ou leur coût en DA (au prix convenu avec le client).
export function resultatObjectif(o: ObjectifMission, lignes: LigneCampagne[], budget: Budget | null) {
  const siennes = lignes.filter((l) => l.genre === o.resultats)
  const resultat = siennes.reduce((s, l) => s + l.resultat, 0)
  if (o.mesure === 'resultats') return { valeur: resultat, atteint: resultat >= o.cible, pct: o.cible > 0 ? Math.round((100 * resultat) / o.cible) : 0 }
  if (!budget || resultat <= 0) return { valeur: null, atteint: false, pct: 0 }
  const calcul = calculDe(budget)
  const depense = siennes.reduce((s, l) => s + l.depense, 0)
  const cout = consomme(budget.budget, calcul.dollars, depense) / resultat
  return { valeur: cout, atteint: cout <= o.cible, pct: o.cible > 0 ? Math.round((100 * cout) / o.cible) : 0 }
}

// La carte « Objectifs et résultats » du brief. Rien s'il n'y a ni objectif ni budget.
export async function ObjectifsResultats({ m, lien, lienPlan }: { m: Pick<Mission, 'objectifs' | 'budget_id' | 'statut'>; lien: string; lienPlan?: string | null }) {
  const lu = m.budget_id ? await lireDuBudget(m.budget_id) : null
  const lignes = lu?.lignes ?? []
  const enCours = m.statut !== 'termine'
  return (
    <section className="pile">
      <div className="ligne entre">
        <h2>Objectifs et résultats</h2>
        <Link className="lien-rouge" href={lien} scroll={false}>
          Modifier
        </Link>
      </div>
      {m.objectifs.length === 0 ? (
        <p className="sous">Aucun objectif chiffré pour l’instant.</p>
      ) : (
        <div className="pj-bord">
          <ul className="pj-liste">
            {m.objectifs.map((o) => {
              const r = resultatObjectif(o, lignes, lu?.budget ?? null)
              const etat = r.atteint ? (
                <Pastille genre="ok" icone="coche">
                  {o.mesure === 'cout' ? 'Atteint' : `Atteint, ${r.pct}\u00a0%`}
                </Pastille>
              ) : r.valeur === null ? (
                <Pastille genre="discret" icone="horloge">
                  Pas encore de résultat
                </Pastille>
              ) : o.mesure === 'cout' ? (
                <Pastille genre="alerte" icone="alerte">
                  Au-dessus
                </Pastille>
              ) : enCours ? (
                <Pastille genre="neutre" icone="demi">
                  {r.pct}&nbsp;% à mi-parcours
                </Pastille>
              ) : (
                <Pastille genre="alerte" icone="alerte">
                  {r.pct}&nbsp;%
                </Pastille>
              )
              return (
                <li key={o.id}>
                  <div className="deux-lignes pj-flex">
                    <span className="fort">{o.label}</span>
                    <span className="petit">{o.mesure === 'cout' ? `Objectif : moins de ${da(o.cible)} par ${o.resultats.replace(/s$/, '')}` : `Objectif : ${nombre(o.cible)} ${o.resultats}`}</span>
                    {o.mesure === 'resultats' && (
                      <div className={`rythme-jauge${r.atteint ? ' fini' : ''}`} style={{ marginTop: 8 }}>
                        <i style={{ width: `${Math.min(100, r.pct)}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="pj-droite">
                    <span className="pj-valeur-petite">{r.valeur === null ? '—' : o.mesure === 'cout' ? da(r.valeur) : nombre(r.valeur)}</span>
                    {etat}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      {m.budget_id && lienPlan && (
        <Link className="lien-rouge" href={lienPlan} scroll={false} style={{ alignSelf: 'flex-start' }}>
          Voir le plan média et les campagnes
        </Link>
      )}
    </section>
  )
}

// Les genres de résultats des campagnes d'un budget, pour choisir ce que mesure un objectif.
export async function genresDuBudget(budgetId: string | null): Promise<string[]> {
  if (!budgetId) return []
  const lu = await lireDuBudget(budgetId)
  return Array.from(new Set((lu?.lignes ?? []).map((l) => l.genre)))
}

// ---------- Pubs liées aux vidéos et aux visuels ----------

// Les pubs des campagnes d'un budget : celles de Meta (chiffres lus chez Meta, en dollars au taux de leur campagne), sinon
// celles de Rubis (chiffres importés).
// Leur genre (proposition 12, validée le 22/12/2026) : celui que Meta donne, avec sa vignette ; une pub de Rubis sur TikTok ou
// YouTube est une vidéo ; sinon on ne le connaît pas.
export async function pubsDuBudget(budgetId: string): Promise<PubLiee[]> {
  const campagnes = await listerCampagnes(budgetId)
  if (!campagnes.length) return []
  const plan = await lirePlanMeta(campagnes, { pubsEnDollars: true })
  const metaIds = campagnes.map((c) => c.meta_campagne_id).filter((x): x is string => Boolean(x))
  const deMeta = new Map<string, { campagne_id: string; genre: 'video' | 'image' | ''; vignette: string }>()
  if (metaIds.length) {
    const supabase = await createClient()
    const { data } = await supabase.from('meta_ads').select('id,campagne_id,genre,vignette').in('campagne_id', metaIds)
    for (const a of (data ?? []) as { id: string; campagne_id: string; genre: 'video' | 'image' | ''; vignette: string }[]) deMeta.set(a.id, a)
  }
  const pubs: PubLiee[] = []
  for (const c of campagnes) {
    if (c.meta_campagne_id) {
      for (const [id, ch] of plan.ads) {
        const a = deMeta.get(id)
        if (a?.campagne_id !== c.meta_campagne_id) continue
        pubs.push({
          id,
          nom: (ch as { nom?: string }).nom ?? id,
          campagne: c.nom,
          depense: ch.depense?.dit ?? '—',
          resultats: ch.resultats !== null ? `${nombre(ch.resultats)} ${ch.resultatsNom}` : '—',
          cout: ch.cout?.dit ?? '—',
          genre: a.genre,
          vignette: a.vignette,
        })
      }
    } else {
      const o = trouverObjectif(c.objectif)
      const genre = /tiktok|youtube/i.test(c.plateforme) ? 'video' : ''
      for (const s of c.adsets)
        for (const a of s.ads)
          pubs.push({
            id: a.id,
            nom: nomAd(c.nom, s.ordre, a.ordre),
            campagne: c.nom,
            depense: a.depense_usd ? usd(a.depense_usd) : '—',
            resultats: a.resultat ? `${nombre(a.resultat)} ${o?.resultats ?? 'résultats'}` : '—',
            cout: coutDit({ depense: a.depense_usd, resultat: a.resultat, cpm: Boolean(o?.cpm) }),
            genre,
            vignette: '',
          })
    }
  }
  return pubs
}

// Pour chaque vidéo ou visuel, ses pubs liées avec leurs chiffres.
export async function pubsDesElements(budgetId: string, elements: { id: string; pubs: string[] }[]): Promise<Map<string, PubLiee[]>> {
  const avecPubs = elements.filter((v) => v.pubs.length)
  if (!avecPubs.length) return new Map()
  const toutes = await pubsDuBudget(budgetId)
  const parId = new Map(toutes.map((p) => [p.id, p]))
  return new Map(avecPubs.map((v) => [v.id, v.pubs.map((id) => parId.get(id)).filter((p): p is PubLiee => Boolean(p))]))
}
