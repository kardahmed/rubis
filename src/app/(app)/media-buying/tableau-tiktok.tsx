import type { ReactNode } from 'react'
import { nomBudget } from '@/lib/budgets'
import { calculer, direIndicateur, type ColonneTableau } from '@/lib/colonnes'
import type { ChiffresTiktokPeriode, LigneTiktok } from '@/lib/donnees-buying-tiktok'
import { nombre, usd } from '@/lib/format'
import { coutParResultat, decimal, enDollarsSiPossible } from '@/lib/meta-libelles'
import { BADGES_SEGMENT } from '@/lib/repartitions'
import type { PlusTiktok, SegmentTiktok } from '@/lib/repartitions-tiktok'
import { objectifTiktok, typeCoutTiktok, type ResultatTiktok } from '@/lib/tiktok-libelles'
import { PoigneeColonne } from '@/components/LargeurColonnes'
import type { LargeurColonne, Largeurs } from '@/lib/largeurs'
import { planColonnes } from './tableau'

// Media buying, onglet TikTok : le tableau dessiné à partir des colonnes choisies (lot E, maquette validée le 25/12/2026),
// comme l'onglet Meta. Le préréglage « Performance » donne le tableau d'avant, à l'identique.

const NB = '\u00a0'
export const VIDE = <span className="sous">—</span>
export const COLLE = { position: 'sticky', top: 0, zIndex: 1, background: 'var(--surface)' } as const
const pourcent = (n: number) => `${decimal(n)}${NB}%`

// Les nombres d'une ligne (campagne, ad set, pub, segment ou total) : de quoi remplir n'importe quelle colonne de chiffres.
// « plus » : la vidéo et les interactions (un âge ou une wilaya ne les a pas). « resultat » : le résultat qui compte pour la ligne.
export type SacTiktok = { devise: string; depense: number; dollars: number | null; impressions: number; couverture: number | null; clics: number; conversions: number; plus: PlusTiktok | null; resultat: ResultatTiktok | null }
export const sacTiktok = (c: ChiffresTiktokPeriode | null, devise: string, resultat: ResultatTiktok | null): SacTiktok | null =>
  c
    ? {
        devise,
        depense: c.depense,
        dollars: c.dollars,
        impressions: c.impressions,
        couverture: c.couverture,
        clics: c.clics,
        conversions: c.conversions,
        plus: { lectures: c.lectures, vues_2s: c.vues_2s, vues_6s: c.vues_6s, p25: c.p25, p50: c.p50, p75: c.p75, p100: c.p100, jaime: c.jaime, commentaires: c.commentaires, partages: c.partages, abonnes: c.abonnes, visites_profil: c.visites_profil },
        resultat,
      }
    : null

// La valeur d'un indicateur pour une formule. La dépense se compte en dollars ; vide quand elle ne se convertit pas.
export function valeurMesureTiktok(s: SacTiktok, m: string): number | null {
  if (m === 'depense') return s.devise === 'USD' ? s.depense : s.dollars
  if (m === 'impressions') return s.impressions
  if (m === 'couverture') return s.couverture
  if (m === 'resultats') return s.resultat ? s.resultat.valeur : null
  if (m === 'clics_lien') return s.clics
  if (m === 'conversions') return s.conversions
  return s.plus ? (s.plus[m as keyof PlusTiktok] ?? null) : null
}

const DE_PLUS = new Set(['lectures', 'vues_2s', 'vues_6s', 'cout_vue_6s', 'p25', 'p50', 'p75', 'p100', 'jaime', 'commentaires', 'partages', 'abonnes', 'visites_profil'])
const CHIFFRES = new Set(['cout_resultat', 'resultats', 'depense', 'impressions', 'cpm', 'couverture', 'repetition', 'cout_1000_personnes', 'clics_lien', 'ctr_lien', 'cpc_lien', 'conversions', 'cout_conversion', ...DE_PLUS])

// Une colonne de chiffres, pour n'importe quelle ligne. « undefined » : la colonne n'est pas une colonne de chiffres.
// « segment » : la ligne d'une répartition (plus légère, avec sa part de la dépense). Les impressions et les clics d'une ligne
// qui a diffusé s'écrivent même à zéro, comme avant le lot E.
function mesure(col: ColonneTableau, s: SacTiktok | null, o: { segment?: boolean; part?: number } = {}): ReactNode | undefined {
  if (col.indicateur) {
    if (!s) return VIDE
    const v = calculer(col.indicateur.formule, (m) => valeurMesureTiktok(s, m))
    return v === null ? VIDE : direIndicateur(v, col.indicateur.format)
  }
  if (!CHIFFRES.has(col.cle)) return undefined
  if (!s || (!o.segment && s.impressions === 0 && s.depense === 0)) return VIDE
  const par = (n: number) => (n > 0 && s.depense > 0 ? enDollarsSiPossible(s.depense / n, s.devise, s.dollars === null ? null : s.dollars / n, true).dit : VIDE)
  const compte = (n: number | undefined) => (n ? nombre(n) : VIDE)
  const p = s.plus
  const r = s.resultat
  switch (col.cle) {
    case 'cout_resultat': {
      const c = r ? coutParResultat(s.depense, s.dollars, r.valeur, typeCoutTiktok(r), s.devise) : null
      if (!c) return VIDE
      if (o.segment) return <span className="fort">{c.dit}</span>
      return (
        <div className="deux-lignes">
          <span className="fort">{c.dit}</span>
          {c.dessous && <span className="petit">{c.dessous}</span>}
        </div>
      )
    }
    case 'resultats':
      if (!r) return VIDE
      if (o.segment) return r.valeur ? nombre(r.valeur) : VIDE
      return (
        <div className="deux-lignes">
          <span className="fort">{nombre(r.valeur)}</span>
          <span className="petit">{r.nom}</span>
        </div>
      )
    case 'depense': {
      if (!(s.depense > 0)) return VIDE
      const d = enDollarsSiPossible(s.depense, s.devise, s.dollars)
      if (o.segment)
        return (
          <div className="deux-lignes">
            <span>{d.dit}</span>
            <span className="petit">{`${Math.round((o.part ?? 0) * 100)}${NB}% de la dépense`}</span>
          </div>
        )
      return (
        <div className="deux-lignes">
          <span className="fort">{d.dit}</span>
          {d.dessous && <span className="petit">{d.dessous}</span>}
        </div>
      )
    }
    case 'impressions':
      return o.segment ? compte(s.impressions) : nombre(s.impressions)
    case 'cpm':
      return s.impressions && s.depense > 0 ? enDollarsSiPossible((s.depense / s.impressions) * 1000, s.devise, s.dollars === null ? null : (s.dollars / s.impressions) * 1000, true).dit : VIDE
    case 'couverture':
      return s.couverture ? nombre(s.couverture) : VIDE
    case 'repetition':
      return s.couverture ? decimal(s.impressions / s.couverture) : VIDE
    case 'cout_1000_personnes':
      return s.couverture ? enDollarsSiPossible((s.depense / s.couverture) * 1000, s.devise, s.dollars === null ? null : (s.dollars / s.couverture) * 1000).dit : VIDE
    case 'clics_lien':
      return o.segment ? compte(s.clics) : nombre(s.clics)
    case 'ctr_lien':
      return s.impressions ? pourcent((s.clics / s.impressions) * 100) : VIDE
    case 'cpc_lien':
      return par(s.clics)
    case 'conversions':
      return compte(s.conversions)
    case 'cout_conversion':
      return par(s.conversions)
    case 'cout_vue_6s':
      return p ? par(p.vues_6s) : VIDE
    default:
      return p ? compte(p[col.cle as keyof PlusTiktok]) : VIDE
  }
}

// La cellule d'une colonne : alignée à droite pour un chiffre, sur une seule ligne pour une date. Une case sans rien reste nue.
function Cellule({ col, fort = false, children }: { col: ColonneTableau; fort?: boolean; children: ReactNode }) {
  if (children === null || children === undefined || children === false) return <td />
  return (
    <td className={col.droite ? `num${fort ? ' fort' : ''}` : undefined} style={col.cle === 'fin' || col.cle === 'debut' ? { whiteSpace: 'nowrap' } : undefined}>
      {children}
    </td>
  )
}

// Ce que Rubis sait d'une campagne et que TikTok ne connaît pas : le client, le bon de commande.
function rubis(cle: string, l: LigneTiktok | undefined): ReactNode | undefined {
  if (cle !== 'client' && cle !== 'bc' && cle !== 'objectif' && cle !== 'compte') return undefined
  if (!l) return VIDE
  if (cle === 'client') return l.plan ? l.plan.client_nom : l.rattache ? l.rattache.client_nom : l.interne ? 'Interne' : VIDE
  if (cle === 'bc') return l.plan ? nomBudget(l.plan.budget) : VIDE
  if (cle === 'objectif') return objectifTiktok(l.tiktok.objectif) || (l.plan?.objectif ?? VIDE)
  return l.tiktok.compte.nom || l.tiktok.compte.id
}

// Les cases d'une ligne : les chiffres, ce qui vient de Rubis, puis ce que la ligne donne elle-même (diffusion, budget, dates…).
export function Cases({ cols, sac, campagne, propre }: { cols: ColonneTableau[]; sac: SacTiktok | null; campagne: LigneTiktok | undefined; propre: (cle: string) => ReactNode }) {
  return (
    <>
      {cols.map((col) => {
        const chiffre = mesure(col, sac)
        const deRubis = chiffre === undefined ? rubis(col.cle, campagne) : undefined
        return (
          <Cellule key={col.cle} col={col}>
            {chiffre !== undefined ? chiffre : deRubis !== undefined ? deRubis : propre(col.cle)}
          </Cellule>
        )
      })}
    </>
  )
}

// Les titres, chacun avec sa poignée pour régler la largeur (maquette validée le 26/12/2026), comme l'onglet Meta.
export function EnTetesTiktok({ premiere, cols, decision }: { premiere: string; cols: ColonneTableau[]; decision: boolean }) {
  return (
    <thead>
      <tr>
        <th scope="col" style={COLLE}>
          <span className="hors-ecran">Allumée</span>
        </th>
        <th scope="col" style={COLLE}>
          {premiere}
          <PoigneeColonne cle="nom" nom={premiere} plateforme="tiktok" />
        </th>
        {decision && (
          <th scope="col" style={COLLE}>
            Décision
            <PoigneeColonne cle="decision" nom="Décision" plateforme="tiktok" />
          </th>
        )}
        {cols.map((c) => (
          <th key={c.cle} scope="col" className={c.droite ? 'num' : undefined} style={COLLE}>
            {c.nom}
            <PoigneeColonne cle={c.cle} nom={c.nom} plateforme="tiktok" />
          </th>
        ))}
      </tr>
    </thead>
  )
}

// La largeur de chaque colonne : la mienne, sinon celle de départ (sans cases à cocher ; « nom » : 360 px au départ).
export const planTiktok = (largeurs: Largeurs, premiere: string, cols: ColonneTableau[], decision: boolean): LargeurColonne[] => planColonnes({ largeurs, coche: false, nom: premiere, departNom: 360, decision, cols })

// Le total des lignes affichées, en dollars quand toutes ont leur conversion. Ce qui ne s'additionne pas reste vide :
// les résultats (objectifs différents), la couverture, la répétition et le coût pour 1 000 personnes.
export function LigneTotalTiktok({ lignes, nom, cols, decision }: { lignes: { chiffres: ChiffresTiktokPeriode | null }[]; nom: string; cols: ColonneTableau[]; decision: boolean }) {
  const avec = lignes.flatMap((l) => (l.chiffres ? [l.chiffres] : []))
  const enDollarsPartout = avec.every((c) => c.dollars !== null || c.depense === 0)
  const somme = (lire: (c: ChiffresTiktokPeriode) => number) => avec.reduce((s, c) => s + lire(c), 0)
  const dollars = somme((c) => c.dollars ?? 0)
  const sac: SacTiktok = {
    devise: 'USD',
    depense: dollars,
    dollars: enDollarsPartout ? dollars : null,
    impressions: somme((c) => c.impressions),
    couverture: null,
    clics: somme((c) => c.clics),
    conversions: somme((c) => c.conversions),
    plus: { lectures: somme((c) => c.lectures), vues_2s: somme((c) => c.vues_2s), vues_6s: somme((c) => c.vues_6s), p25: somme((c) => c.p25), p50: somme((c) => c.p50), p75: somme((c) => c.p75), p100: somme((c) => c.p100), jaime: somme((c) => c.jaime), commentaires: somme((c) => c.commentaires), partages: somme((c) => c.partages), abonnes: somme((c) => c.abonnes), visites_profil: somme((c) => c.visites_profil) },
    resultat: null,
  }
  const ARGENT = new Set(['cpc_lien', 'cout_conversion', 'cout_vue_6s'])
  const cellule = (col: ColonneTableau): ReactNode => {
    if (col.indicateur) return mesure(col, enDollarsPartout ? sac : { ...sac, devise: '' })
    switch (col.cle) {
      case 'cout_resultat':
        return <span className="petit">Objectifs différents</span>
      case 'resultats':
      case 'couverture':
      case 'repetition':
      case 'cout_1000_personnes':
        return null
      case 'depense':
        return enDollarsPartout ? usd(dollars) : VIDE
      case 'cpm':
        return enDollarsPartout && sac.impressions ? usd((dollars / sac.impressions) * 1000) : VIDE
      case 'impressions':
        return nombre(sac.impressions)
      case 'clics_lien':
        return nombre(sac.clics)
      case 'ctr_lien':
        return sac.impressions ? pourcent((sac.clics / sac.impressions) * 100) : VIDE
      default:
        if (ARGENT.has(col.cle) && !enDollarsPartout) return VIDE
        return mesure(col, sac, { segment: true }) ?? null
    }
  }
  return (
    <tr className="total">
      <td />
      <td className="fort">
        Résultats de {lignes.length} {nom}
        {lignes.length > 1 ? 's' : ''}
      </td>
      {decision && <td />}
      {cols.map((col) => (
        <Cellule key={col.cle} col={col} fort={col.cle === 'depense'}>
          {cellule(col)}
        </Cellule>
      ))}
    </tr>
  )
}

// Les segments d'une ligne (par âge, genre, placement, wilaya ou jour) : les mêmes colonnes, et un badge de décision quand il y
// en a un. Un segment n'a pas de couverture ; un âge ou une wilaya n'a ni vidéo ni interactions : ces cases restent vides,
// comme ce qui ne se découpe pas (diffusion, budget, dates…).
const SANS_SEGMENT = new Set(['couverture', 'repetition', 'cout_1000_personnes'])
export function SegmentsTiktok({ segments, devise, decision, cols }: { segments: SegmentTiktok[]; devise: string; decision: boolean; cols: ColonneTableau[] }) {
  return (
    <>
      {segments.map((s) => {
        const sac: SacTiktok = { devise, depense: s.depense, dollars: s.dollars, impressions: s.impressions, couverture: null, clics: s.clics, conversions: s.conversions, plus: s.plus, resultat: s.resultat }
        return (
          <tr key={s.cle} className="ligne-segment">
            <td />
            <td>
              <span className="segment-nom">{s.nom}</span>
            </td>
            {decision && (
              <td>
                {s.badge ? (
                  <div className="segment-decision">
                    <span className={`creatif-badge ${BADGES_SEGMENT[s.badge].ton}`}>{BADGES_SEGMENT[s.badge].nom}</span>
                    <span className="petit">{s.pourquoi}</span>
                  </div>
                ) : (
                  VIDE
                )}
              </td>
            )}
            {cols.map((col) => (
              <Cellule key={col.cle} col={col}>
                {SANS_SEGMENT.has(col.cle) || (!s.plus && DE_PLUS.has(col.cle)) ? null : (mesure(col, sac, { segment: true, part: s.part }) ?? null)}
              </Cellule>
            ))}
          </tr>
        )
      })}
    </>
  )
}
