// Repères maison (ligne 7, maquette validée le 15/12/2026) : mes vrais coûts passés, par objectif et par pays, sur tous mes
// comptes Meta. Chaque coût de Media buying est noté bon, normal ou cher, et Media planning calcule ses objectifs avec le repère.
// Bon : le quart le moins cher de mes campagnes passées. Cher : le quart le plus cher. Ce fichier ne lit rien : il calcule.
import { objectifMeta, resultatMeta } from './meta-libelles'

// Il faut au moins 5 campagnes pour un repère.
export const MINIMUM = 5

// Ce que Meta compte, dit au singulier pour « par … ». Un résultat qui n'est pas ici n'a pas de repère : Rubis ne sait pas le comparer.
const UNITES: Record<string, string> = {
  prospects: 'prospect',
  conversations: 'conversation',
  appels: 'appel',
  ThruPlays: 'ThruPlay',
  'vues de 2 secondes': 'vue de 2 secondes',
  'clics sur le lien': 'clic sur le lien',
  'vues de la page': 'vue de la page',
  'visites du profil': 'visite du profil',
  interactions: 'interaction',
  'mentions J’aime': 'mention J’aime',
  achats: 'achat',
  inscriptions: 'inscription',
  installations: 'installation',
}
// Ce qui se compte pour 1 000 : les personnes touchées, les impressions.
const PAR_MILLE: Record<string, string> = { 'personnes touchées': 'personnes', impressions: 'impressions' }

export type Famille = { cle: string; unite: string; mille: boolean }
// La famille d'un résultat de Meta : « prospects », au coût « par prospect » ; « personnes touchées », « pour 1 000 personnes ».
export function familleDe(resultatType: string): Famille | null {
  const cle = resultatMeta(resultatType)
  if (PAR_MILLE[cle]) return { cle, unite: `pour 1 000 ${PAR_MILLE[cle]}`, mille: true }
  return UNITES[cle] ? { cle, unite: `par ${UNITES[cle]}`, mille: false } : null
}

// ---------- Media planning : le repère d'une campagne en préparation ----------

// L'objectif de performance du planning, et la famille du résultat que Meta comptera.
const FAMILLE_DU_PLAN: Record<string, string> = {
  Couverture: 'personnes touchées',
  'Couverture unique quotidienne': 'personnes touchées',
  Impressions: 'impressions',
  'Vues ThruPlay': 'ThruPlays',
  'Vues de 2 s': 'vues de 2 secondes',
  'Clics sur un lien': 'clics sur le lien',
  'Vues de la page de destination': 'vues de la page',
  'Visites du profil': 'visites du profil',
  Appels: 'appels',
  'Conversations WhatsApp': 'conversations',
  'Conversations Messenger': 'conversations',
  'Conversations Instagram': 'conversations',
  'Interactions avec la publication': 'interactions',
  Prospects: 'prospects',
  'Prospects de conversion': 'prospects',
  'Prospects par message': 'prospects',
  'Achats par message': 'achats',
  Installations: 'installations',
}
// La clé du repère d'une campagne du planning : son objectif (« Prospects · Conversions »), et le pays de sa zone
// (« Chlef, Alger » : Algérie). « pays » : les pays que le planning sait viser ; tout autre lieu est une wilaya d'Algérie.
export function cleDuPlan(objectif: string, lieux: string[], pays: string[]): string | null {
  const i = objectif.indexOf(' · ')
  if (i < 0) return null
  const campagne = objectif.slice(0, i)
  const performance = objectif.slice(i + 3)
  // Sur un site, une conversion est un prospect pour une campagne de prospects, un achat pour une campagne de ventes.
  const famille = performance === 'Conversions' || performance === 'Valeur des conversions' ? (campagne === 'Prospects' ? 'prospects' : campagne === 'Ventes' ? 'achats' : '') : (FAMILLE_DU_PLAN[performance] ?? '')
  const vises = [...new Set(lieux.map((l) => (pays.includes(l) ? l : 'Algérie')))]
  if (!famille || vises.length === 0) return null
  return cleRepere(campagne, famille, vises.length > 1 ? 'Plusieurs pays' : vises[0])
}

// ---------- Le pays d'une campagne : celui que visent ses ad sets ----------

type Lieu = { country?: unknown }
// Les pays d'un ciblage de Meta (geo_locations) : les pays visés, et ceux de ses régions, villes et points.
export function paysDuCiblage(geo: unknown): string[] {
  if (!geo || typeof geo !== 'object') return []
  const g = geo as Record<string, unknown>
  const liste = (v: unknown) => (Array.isArray(v) ? v : [])
  const codes = [...liste(g.countries), ...['regions', 'cities', 'custom_locations', 'places', 'zips', 'geo_markets'].flatMap((k) => liste(g[k]).map((x) => (x as Lieu | null)?.country))]
  return [...new Set(codes.filter((c): c is string => typeof c === 'string' && /^[A-Za-z]{2}$/.test(c)).map((c) => c.toUpperCase()))].sort()
}
const NOMS = new Intl.DisplayNames(['fr'], { type: 'region' })
// « Algérie » pour un seul pays ; plusieurs pays visés ensemble ne se comparent pas à un pays seul.
export function direPays(codes: string[]): string {
  if (codes.length === 0) return 'Pays inconnu'
  if (codes.length > 1) return 'Plusieurs pays'
  try {
    return NOMS.of(codes[0]) ?? codes[0]
  } catch {
    return codes[0]
  }
}

// ---------- Les repères ----------

// Une campagne passée : son objectif chez Meta, ce qu'elle compte, où elle diffuse, et ses chiffres depuis le début (en dollars).
export type Passee = { objectif: string; resultat_type: string; pays: string; dollars: number | null; resultats: number | null; impressions: number }
export type Repere = {
  cle: string
  // « Prospects », « par prospect », « Algérie ».
  objectif: string
  famille: string
  unite: string
  mille: boolean
  pays: string
  // Les campagnes qui ont un coût (une dépense et au moins un résultat), ce qu'elles ont dépensé, leur CPM.
  n: number
  depense: number
  cpm: number | null
  // Sous « bon » : le quart le moins cher. Au-dessus de « cher » : le quart le plus cher. Vides sous 5 campagnes.
  bon: number | null
  median: number | null
  cher: number | null
}

export const cleRepere = (objectif: string, famille: string, pays: string) => `${objectif}|${famille}|${pays}`
// La clé du repère d'une campagne ; null si Rubis ne sait pas comparer ce qu'elle compte.
export function cleDe(objectifMetaCode: string, resultatType: string, pays: string): string | null {
  const f = familleDe(resultatType)
  return f ? cleRepere(objectifMeta(objectifMetaCode), f.cle, pays) : null
}

// Le quantile d'une liste triée, entre deux valeurs quand il tombe entre elles.
function quantile(tries: number[], q: number) {
  const i = (tries.length - 1) * q
  const bas = Math.floor(i)
  const haut = Math.ceil(i)
  return tries[bas] + (tries[haut] - tries[bas]) * (i - bas)
}

export function calculerReperes(campagnes: Passee[]): Repere[] {
  const groupes = new Map<string, { objectif: string; f: Famille; pays: string; couts: number[]; depense: number; impressions: number }>()
  for (const c of campagnes) {
    const f = familleDe(c.resultat_type)
    if (!f || c.dollars === null || !(c.dollars > 0) || !c.resultats || !(c.resultats > 0)) continue
    const objectif = objectifMeta(c.objectif)
    const cle = cleRepere(objectif, f.cle, c.pays)
    const g = groupes.get(cle) ?? { objectif, f, pays: c.pays, couts: [], depense: 0, impressions: 0 }
    g.couts.push((c.dollars / c.resultats) * (f.mille ? 1000 : 1))
    g.depense += c.dollars
    g.impressions += c.impressions
    groupes.set(cle, g)
  }
  return [...groupes.entries()]
    .map(([cle, g]) => {
      const tries = [...g.couts].sort((a, b) => a - b)
      const assez = tries.length >= MINIMUM
      return {
        cle,
        objectif: g.objectif,
        famille: g.f.cle,
        unite: g.f.unite,
        mille: g.f.mille,
        pays: g.pays,
        n: tries.length,
        depense: Math.round(g.depense * 100) / 100,
        cpm: g.impressions > 0 ? (g.depense / g.impressions) * 1000 : null,
        bon: assez ? quantile(tries, 0.25) : null,
        median: assez ? quantile(tries, 0.5) : null,
        cher: assez ? quantile(tries, 0.75) : null,
      }
    })
    .sort((a, b) => Number(b.bon !== null) - Number(a.bon !== null) || b.n - a.n || a.objectif.localeCompare(b.objectif, 'fr') || a.pays.localeCompare(b.pays, 'fr'))
}

export type Note = 'bon' | 'normal' | 'cher'
export const NOTES: Record<Note, [string, string]> = { bon: ['ok', 'Bon'], normal: ['', 'Normal'], cher: ['alerte', 'Cher'] }
// La note d'un coût (en dollars ; pour 1 000 quand le repère se compte pour 1 000) ; null sans repère.
export function noter(cout: number | null, r: Repere | null | undefined): Note | null {
  if (cout === null || !(cout > 0) || !r || r.bon === null || r.cher === null) return null
  return cout < r.bon ? 'bon' : cout > r.cher ? 'cher' : 'normal'
}

// Un coût se dit avec assez de chiffres pour distinguer deux coûts voisins : « 0,64 $ », « 0,0008 $ ».
export function direCout(n: number): string {
  const decimales = n >= 0.1 ? 2 : n >= 0.01 ? 3 : 4
  return `${n.toFixed(decimales).replace('.', ',')} $`
}
