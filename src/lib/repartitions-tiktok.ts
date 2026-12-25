import { WILAYAS } from './ads'
import { dateFr } from './calculs'
import { toutes } from './donnees-buying'
import type { Periode } from './periodes'
import { decider, type BadgeSegment, type NiveauRepartition } from './repartitions'
import { createClient } from './supabase/server'
import { resultatCampagneTiktok, type ResultatTiktok } from './tiktok-libelles'

// Media buying, onglet TikTok, Répartition (lot E, maquette validée le 25/12/2026) : chaque campagne découpée par âge, genre,
// placement ou wilaya, et chaque ligne par jour, comme l'onglet Meta. Les badges de décision suivent les règles de Meta.
// TikTok donne l'âge, le genre, le placement et la région par campagne, sur la dernière année, d'un bloc : Rubis les lit une
// fois par jour (tiktok_repartitions). Les jours viennent des chiffres de chaque pub, jour par jour (tiktok_jours).

export type CleRepartitionTiktok = 'age' | 'genre' | 'age_genre' | 'placement' | 'wilaya' | 'jour'
export const REPARTITIONS_TIKTOK: { cle: CleRepartitionTiktok; nom: string; groupe: string; badges: boolean; niveaux: NiveauRepartition[] }[] = [
  { cle: 'age', nom: 'Âge', groupe: 'Qui', badges: true, niveaux: ['campagne'] },
  { cle: 'genre', nom: 'Genre', groupe: 'Qui', badges: true, niveaux: ['campagne'] },
  { cle: 'age_genre', nom: 'Âge et genre', groupe: 'Qui', badges: true, niveaux: ['campagne'] },
  { cle: 'placement', nom: 'Placement', groupe: 'Où', badges: true, niveaux: ['campagne'] },
  { cle: 'wilaya', nom: 'Wilaya', groupe: 'Où', badges: true, niveaux: ['campagne'] },
  { cle: 'jour', nom: 'Jour', groupe: 'Quand', badges: false, niveaux: ['campagne', 'adset', 'ad'] },
]

// Ce qu'un jour donne en plus de la dépense, des impressions, des clics et des conversions (un âge ou une wilaya ne le donne pas).
export type PlusTiktok = { lectures: number; vues_2s: number; vues_6s: number; p25: number; p50: number; p75: number; p100: number; jaime: number; commentaires: number; partages: number; abonnes: number; visites_profil: number }
const CLES_PLUS = ['lectures', 'vues_2s', 'vues_6s', 'p25', 'p50', 'p75', 'p100', 'jaime', 'commentaires', 'partages', 'abonnes', 'visites_profil'] as const
const plusVide = (): PlusTiktok => Object.fromEntries(CLES_PLUS.map((k) => [k, 0])) as PlusTiktok

export type SegmentTiktok = {
  cle: string
  nom: string
  depense: number
  dollars: number | null
  impressions: number
  clics: number
  conversions: number
  plus: PlusTiktok | null
  // Le résultat de la ligne, compté sur ce segment ; vide quand TikTok ne le découpe pas ainsi (personnes touchées, vues…).
  resultat: ResultatTiktok | null
  resultats: number | null
  part: number
  badge: BadgeSegment | null
  pourquoi: string
}
// Une ligne à découper : son résultat dépend de l'objectif de TikTok et de celui du plan. « taux » : des dollars par unité
// de la devise du compte (1 en dollars ; vide si la conversion n'est pas connue).
export type ParentTiktok = { id: string; devise: string; taux: number | null; objectif: string; plan: string | null }

const GENRES: Record<string, string> = { MALE: 'Hommes', FEMALE: 'Femmes', NONE: 'Genre non précisé' }
const PLACEMENTS: Record<string, string> = {
  PLACEMENT_TIKTOK: 'TikTok',
  PLACEMENT_PANGLE: 'Pangle',
  PLACEMENT_TOPBUZZ: 'TopBuzz',
  PLACEMENT_GLOBAL_APP_BUNDLE: 'Global App Bundle',
  PLACEMENT_LEMON8: 'Lemon8',
  PLACEMENT_HELO: 'Helo',
}
const lisible = (s: string) => s.toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
const age = (a: string) => {
  if (a === 'NONE' || !a) return 'Âge inconnu'
  const m = /^AGE_(\d+)_(\d+)$/.exec(a)
  if (!m) return lisible(a)
  return Number(m[2]) >= 100 ? `${m[1]} ans et plus` : `${m[1]}-${m[2]} ans`
}
// Les wilayas, dans l'ordre de leur numéro (01 Adrar… 58 El Meniaa) : TikTok les désigne par leur identifiant GeoNames.
const GEONAMES_WILAYAS = [
  '2508807', '2501296', '2491188', '2484618', '2505569', '2505325', '2503822', '2505525', '2503765', '2502951',
  '2478217', '2477457', '2475683', '2476893', '2475741', '2507475', '2500013', '2492910', '2481696', '2482557',
  '2479532', '2481001', '2506994', '2495659', '2501147', '2488831', '2487130', '2486682', '2490095', '2485794',
  '2485920', '2498541', '2493455', '2503699', '2502638', '2497322', '2476302', '2475858', '2497406', '2491887',
  '2479213', '2476027', '2487449', '2508226', '2486512', '2507899', '2496045', '2483666', '12226384', '12226383',
  '12226392', '12226385', '12226387', '12226386', '12226390', '12226388', '12226391', '12226389',
]
const WILAYA_DE = new Map(GEONAMES_WILAYAS.map((id, i) => [id, WILAYAS[i]]))

// La clé gardée en base (« AGE_25_34 · MALE », « PLACEMENT_TIKTOK », l'identifiant d'une région) devient la clé du segment
// demandé. Une région hors d'Algérie va dans « Hors Algérie » ; « -1 » : TikTok ne sait pas.
const GENRE_EN_BASE: Record<Exclude<CleRepartitionTiktok, 'jour'>, string> = { age: 'age_genre', genre: 'age_genre', age_genre: 'age_genre', placement: 'emplacement', wilaya: 'region' }
function cleDe(rep: Exclude<CleRepartitionTiktok, 'jour'>, c: string) {
  const [a, g] = c.split(' · ')
  if (rep === 'age') return a || 'NONE'
  if (rep === 'genre') return g || 'NONE'
  if (rep === 'wilaya') return WILAYA_DE.has(c) || c === '-1' ? c : 'hors'
  return c
}
function nomDe(rep: CleRepartitionTiktok, k: string) {
  if (rep === 'jour') return dateFr(k)
  if (rep === 'age') return age(k)
  if (rep === 'genre') return GENRES[k] ?? lisible(k)
  if (rep === 'age_genre') {
    const [a, g] = k.split(' · ')
    return `${GENRES[g] ?? lisible(g ?? '')}, ${age(a)}`
  }
  if (rep === 'placement') return PLACEMENTS[k] ?? lisible(k.replace(/^PLACEMENT_/, ''))
  return k === '-1' ? 'Inconnue' : k === 'hors' ? 'Hors Algérie' : (WILAYA_DE.get(k) ?? k)
}
// « Âge inconnu » n'a pas de badge (proposition validée le 25/12/2026) : TikTok y range des conversions presque sans dépense.
const ageInconnu = (rep: CleRepartitionTiktok, k: string) => (rep === 'age' && k === 'NONE') || (rep === 'age_genre' && k.split(' · ')[0] === 'NONE')

type Brut = { parent: string; cle: string; depense: number; impressions: number; clics: number; conversions: number; plus: PlusTiktok | null }
const COLONNE_JOUR: Record<NiveauRepartition, 'campagne_id' | 'adgroup_id' | 'ad_id'> = { campagne: 'campagne_id', adset: 'adgroup_id', ad: 'ad_id' }

// Les segments de chaque ligne affichée (campagne, ad set ou pub), sur la période. « tout » : sans plafond de lignes.
// L'âge, le genre, le placement et la wilaya se demandent sans période (« Maximum ») : TikTok les donne sur la dernière année.
export async function lireRepartitionTiktok(rep: CleRepartitionTiktok, niveau: NiveauRepartition, parents: ParentTiktok[], periode: Periode, tout = false): Promise<Map<string, SegmentTiktok[]>> {
  const sortie = new Map<string, SegmentTiktok[]>()
  const def = REPARTITIONS_TIKTOK.find((r) => r.cle === rep)
  if (!def || !def.niveaux.includes(niveau) || parents.length === 0) return sortie
  if (rep !== 'jour' && periode.depuis) return sortie
  const supabase = await createClient()
  const bruts: Brut[] = []
  const ids = parents.map((p) => p.id)
  for (let i = 0; i < ids.length; i += 100) {
    const paquet = ids.slice(i, i + 100)
    if (rep === 'jour') {
      const col = COLONNE_JOUR[niveau]
      type Ligne = Record<string, unknown> & { jour: string }
      const lignes = await toutes<Ligne>('Lecture des jours de TikTok', (de, a) => {
        let q = supabase.from('tiktok_jours').select(`${col},jour,depense,impressions,clics,conversions,${CLES_PLUS.join(',')}`).in(col, paquet).lte('jour', periode.jusqua)
        if (periode.depuis) q = q.gte('jour', periode.depuis)
        return q.order('ad_id').order('jour').range(de, a) as unknown as PromiseLike<{ data: unknown; error: { message: string } | null }>
      })
      for (const l of lignes) {
        const plus = plusVide()
        for (const k of CLES_PLUS) plus[k] = Number(l[k] ?? 0) || 0
        bruts.push({ parent: String(l[col] ?? ''), cle: l.jour, depense: Number(l.depense ?? 0) || 0, impressions: Number(l.impressions ?? 0) || 0, clics: Number(l.clics ?? 0) || 0, conversions: Number(l.conversions ?? 0) || 0, plus })
      }
    } else {
      type Ligne = { campagne_id: string; cle: string; depense: number | string; impressions: number | string; clics: number | string; conversions: number | string }
      const lignes = await toutes<Ligne>('Lecture des répartitions de TikTok', (de, a) =>
        supabase.from('tiktok_repartitions').select('campagne_id,cle,depense,impressions,clics,conversions').in('campagne_id', paquet).eq('genre', GENRE_EN_BASE[rep]).order('campagne_id').order('cle').range(de, a),
      )
      for (const l of lignes) bruts.push({ parent: l.campagne_id, cle: cleDe(rep, l.cle), depense: Number(l.depense) || 0, impressions: Number(l.impressions) || 0, clics: Number(l.clics) || 0, conversions: Number(l.conversions) || 0, plus: null })
    }
  }
  if (bruts.length === 0) return sortie
  const parentDe = new Map(parents.map((p) => [p.id, p]))
  const parParent = new Map<string, Map<string, Brut>>()
  for (const b of bruts) {
    const segs = parParent.get(b.parent) ?? new Map<string, Brut>()
    const s = segs.get(b.cle) ?? { parent: b.parent, cle: b.cle, depense: 0, impressions: 0, clics: 0, conversions: 0, plus: b.plus ? plusVide() : null }
    s.depense += b.depense
    s.impressions += b.impressions
    s.clics += b.clics
    s.conversions += b.conversions
    if (s.plus && b.plus) for (const k of CLES_PLUS) s.plus[k] += b.plus[k]
    segs.set(b.cle, s)
    parParent.set(b.parent, segs)
  }
  // Le résultat de la ligne, compté sur un segment : ce que TikTok ne découpe pas ainsi (personnes touchées toujours, vues et
  // interactions hors des jours) reste vide.
  const resultatDe = (p: ParentTiktok, s: { depense: number; impressions: number; clics: number; conversions: number; plus: PlusTiktok | null }): ResultatTiktok | null => {
    const x = s.plus
    const r = resultatCampagneTiktok(
      { depense: s.depense, dollars: null, impressions: s.impressions, couverture: Number.NaN, clics: s.clics, lectures: x?.lectures ?? Number.NaN, vues_2s: x?.vues_2s ?? Number.NaN, vues_6s: x?.vues_6s ?? Number.NaN, jaime: x?.jaime ?? Number.NaN, commentaires: x?.commentaires ?? Number.NaN, partages: x?.partages ?? Number.NaN, visites_profil: x?.visites_profil ?? Number.NaN, conversions: s.conversions },
      p.objectif,
      p.plan,
    )
    return r && Number.isFinite(r.valeur) ? r : null
  }
  const ordre = (a: SegmentTiktok, b: SegmentTiktok) => (rep === 'jour' ? b.cle.localeCompare(a.cle) : rep === 'age' || rep === 'age_genre' ? a.cle.localeCompare(b.cle, 'fr', { numeric: true }) : b.depense - a.depense)
  const plafond = tout ? 400 : rep === 'jour' ? 14 : 12
  for (const [id, segs] of parParent) {
    const p = parentDe.get(id)
    if (!p) continue
    const dollars = (n: number) => (p.taux === null ? null : n * p.taux)
    const liste: SegmentTiktok[] = [...segs.values()]
      .filter((s) => s.depense > 0 || s.impressions > 0)
      .map((s) => {
        const resultat = resultatDe(p, s)
        return { cle: s.cle, nom: nomDe(rep, s.cle), depense: s.depense, dollars: dollars(s.depense), impressions: s.impressions, clics: s.clics, conversions: s.conversions, plus: s.plus, resultat, resultats: resultat ? resultat.valeur : null, part: 0, badge: null, pourquoi: '' }
      })
    const depense = liste.reduce((t, s) => t + s.depense, 0)
    const resultats = liste.reduce((t, s) => t + (s.resultats ?? 0), 0)
    const moyen = resultats > 0 ? depense / resultats : null
    for (const s of liste) {
      s.part = depense > 0 ? s.depense / depense : 0
      if (def.badges && liste.length > 1 && !ageInconnu(rep, s.cle)) decider(s, moyen)
    }
    // Trop de lignes : les plus grosses dépenses (ou les jours les plus récents), et le reste en une ligne.
    let gardes = liste
    if (liste.length > plafond) {
      const tri = [...liste].sort((a, b) => (rep === 'jour' ? b.cle.localeCompare(a.cle) : b.depense - a.depense))
      const reste = tri.slice(plafond)
      const somme = (lire: (s: SegmentTiktok) => number) => reste.reduce((t, s) => t + lire(s), 0)
      const tousPlus = reste.every((s) => s.plus)
      const plus = tousPlus ? plusVide() : null
      if (plus) for (const s of reste) for (const k of CLES_PLUS) plus[k] += s.plus![k]
      const autres = { depense: somme((s) => s.depense), impressions: somme((s) => s.impressions), clics: somme((s) => s.clics), conversions: somme((s) => s.conversions), plus }
      const resultat = resultatDe(p, autres)
      gardes = tri.slice(0, plafond).sort(ordre)
      gardes.push({ cle: '~autres', nom: rep === 'jour' ? `${reste.length} jours plus anciens` : `${reste.length} autres`, ...autres, dollars: dollars(autres.depense), resultat, resultats: resultat ? resultat.valeur : null, part: somme((s) => s.part), badge: null, pourquoi: '' })
    } else gardes.sort(ordre)
    sortie.set(id, gardes)
  }
  return sortie
}
