import { nombre } from './format'
import { decimal, enDollarsSiPossible } from './meta-libelles'

// Media buying, « Colonnes » (ligne 2, maquettes validées le 15/12/2026) : les colonnes au choix, les préréglages,
// et mes indicateurs (une formule entre des indicateurs). Ce fichier ne lit rien : il sert au serveur comme au navigateur.

export type NiveauColonne = 'campagne' | 'adset' | 'ad'
export type Famille = 'resultats' | 'diffusion' | 'clics' | 'video' | 'interactions' | 'rubis'
export const FAMILLES: [Famille, string][] = [
  ['resultats', 'Résultats et dépense'],
  ['diffusion', 'Diffusion'],
  ['clics', 'Clics'],
  ['video', 'Vidéo'],
  ['interactions', 'Interactions'],
  ['rubis', 'Rubis'],
]

// « plus » : la colonne a besoin des sommes Vidéo et Interactions (lues seulement quand une colonne affichée en a besoin).
// « niveaux » : où la colonne existe ; ailleurs elle ne s'affiche pas. « titres » : un choix qui donne plusieurs colonnes.
export type Colonne = { cle: string; nom: string; famille: Famille; droite: boolean; plus?: boolean; niveaux?: NiveauColonne[]; titres?: [string, string][] }
export const COLONNES: Colonne[] = [
  { cle: 'resultats', nom: 'Résultats', famille: 'resultats', droite: true },
  { cle: 'cout_resultat', nom: 'Coût par résultat', famille: 'resultats', droite: true },
  { cle: 'depense', nom: 'Montant dépensé', famille: 'resultats', droite: true },
  { cle: 'budget', nom: 'Budget', famille: 'resultats', droite: true },
  { cle: 'objectif_calcule', nom: 'Objectif calculé', famille: 'resultats', droite: true, niveaux: ['campagne'] },
  { cle: 'ecart', nom: 'Écart', famille: 'resultats', droite: true, niveaux: ['campagne'] },
  // Les actions que Rubis lit déjà chez Meta, une colonne chacune comme chez Meta (Ahmad, 21/12/2026).
  { cle: 'prospects', nom: 'Prospects', famille: 'resultats', droite: true, plus: true },
  { cle: 'achats', nom: 'Achats', famille: 'resultats', droite: true, plus: true },
  { cle: 'inscriptions', nom: 'Inscriptions terminées', famille: 'resultats', droite: true, plus: true },
  { cle: 'diffusion', nom: 'Diffusion', famille: 'diffusion', droite: false },
  { cle: 'impressions', nom: 'Impressions', famille: 'diffusion', droite: true },
  { cle: 'cpm', nom: 'CPM', famille: 'diffusion', droite: true },
  { cle: 'couverture', nom: 'Couverture', famille: 'diffusion', droite: true },
  { cle: 'repetition', nom: 'Répétition', famille: 'diffusion', droite: true },
  // Les coûts que Meta et TikTok donnent (Ahmad, 21/12/2026), calculés sur ce que Rubis lit déjà.
  { cle: 'cout_1000_personnes', nom: 'Coût pour 1 000 personnes touchées', famille: 'diffusion', droite: true },
  // La date de début (Ahmad, 21/12/2026), comme chez Meta et dans l'espace client.
  { cle: 'debut', nom: 'Début', famille: 'diffusion', droite: false },
  { cle: 'fin', nom: 'Fin', famille: 'diffusion', droite: false },
  { cle: 'ctr', nom: 'CTR (tous)', famille: 'clics', droite: true },
  { cle: 'clics_lien', nom: 'Clics sur le lien', famille: 'clics', droite: true },
  { cle: 'clics', nom: 'Clics (tous)', famille: 'clics', droite: true },
  { cle: 'ctr_lien', nom: 'CTR du lien', famille: 'clics', droite: true },
  { cle: 'cpc_lien', nom: 'Coût par clic sur le lien', famille: 'clics', droite: true },
  { cle: 'cpc_tous', nom: 'Coût par clic (tous)', famille: 'clics', droite: true },
  { cle: 'vues_destination', nom: 'Vues de page de destination', famille: 'clics', droite: true, plus: true },
  // Les lectures de la vidéo (21/12/2026) : Rubis les lit chez Meta depuis le début, comme Meta et TikTok elles ont leur colonne.
  { cle: 'lectures', nom: 'Lectures de la vidéo', famille: 'video', droite: true, plus: true },
  { cle: 'vues_3s', nom: 'Vues de 3 secondes', famille: 'video', droite: true, plus: true },
  { cle: 'cout_vue_3s', nom: 'Coût par vue de 3 secondes', famille: 'video', droite: true, plus: true },
  { cle: 'thruplays', nom: 'ThruPlays', famille: 'video', droite: true, plus: true },
  { cle: 'cout_thruplay', nom: 'Coût par ThruPlay', famille: 'video', droite: true, plus: true },
  // Une colonne par seuil, comme chez Meta et TikTok (Ahmad, 21/12/2026) : on coche 25 % sans prendre les quatre autres.
  { cle: 'p25', nom: 'Vidéo vue à 25 %', famille: 'video', droite: true, plus: true },
  { cle: 'p50', nom: 'Vidéo vue à 50 %', famille: 'video', droite: true, plus: true },
  { cle: 'p75', nom: 'Vidéo vue à 75 %', famille: 'video', droite: true, plus: true },
  { cle: 'p95', nom: 'Vidéo vue à 95 %', famille: 'video', droite: true, plus: true },
  { cle: 'p100', nom: 'Vidéo vue à 100 %', famille: 'video', droite: true, plus: true },
  { cle: 'accroche', nom: 'Accroche', famille: 'video', droite: true, plus: true },
  { cle: 'tenue', nom: 'Tenue', famille: 'video', droite: true, plus: true },
  { cle: 'interactions_publication', nom: 'Interactions avec la publication', famille: 'interactions', droite: true, plus: true },
  { cle: 'reactions', nom: 'Réactions', famille: 'interactions', droite: true, plus: true },
  { cle: 'commentaires', nom: 'Commentaires', famille: 'interactions', droite: true, plus: true },
  { cle: 'partages', nom: 'Partages', famille: 'interactions', droite: true, plus: true },
  { cle: 'enregistrements', nom: 'Enregistrements', famille: 'interactions', droite: true, plus: true },
  { cle: 'jaime_page', nom: 'J’aime la Page', famille: 'interactions', droite: true, plus: true },
  { cle: 'conversations', nom: 'Conversations', famille: 'interactions', droite: true, plus: true },
  { cle: 'cout_conversation', nom: 'Coût par conversation', famille: 'interactions', droite: true, plus: true },
  { cle: 'nouveaux_contacts', nom: 'Nouveaux contacts de messagerie', famille: 'interactions', droite: true, plus: true },
  { cle: 'appels', nom: 'Appels', famille: 'interactions', droite: true, plus: true },
  // Les appels qui durent (16/12/2026) : Meta compte l'appel dès qu'il est lancé ; ces deux-là disent si quelqu'un a parlé.
  { cle: 'appels_20s', nom: 'Appels de 20 s', famille: 'interactions', droite: true, plus: true },
  { cle: 'appels_60s', nom: 'Appels d’une minute', famille: 'interactions', droite: true, plus: true },
  { cle: 'cout_appel_60s', nom: 'Coût par appel d’une minute', famille: 'interactions', droite: true, plus: true },
  { cle: 'client', nom: 'Client', famille: 'rubis', droite: false },
  { cle: 'bc', nom: 'Bon de commande', famille: 'rubis', droite: false },
  { cle: 'objectif', nom: 'Objectif', famille: 'rubis', droite: false },
  { cle: 'compte', nom: 'Compte pub', famille: 'rubis', droite: false },
]
const PAR_CLE = new Map(COLONNES.map((c) => [c.cle, c]))

// Les préréglages de Rubis. « Performance » : le tableau d'avant, dans le même ordre.
export type Prereglage = { cle: string; nom: string; colonnes: string[] }
export const PREREGLAGES: Prereglage[] = [
  { cle: 'performance', nom: 'Performance', colonnes: ['diffusion', 'cout_resultat', 'resultats', 'budget', 'depense', 'impressions', 'cpm', 'couverture', 'repetition', 'ctr', 'clics_lien', 'fin', 'objectif_calcule', 'ecart'] },
  { cle: 'performance_clics', nom: 'Performance et clics', colonnes: ['diffusion', 'cout_resultat', 'resultats', 'budget', 'depense', 'impressions', 'cpm', 'couverture', 'repetition', 'clics_lien', 'cpc_lien', 'ctr_lien', 'clics', 'ctr', 'fin'] },
  { cle: 'interactions', nom: 'Interactions', colonnes: ['diffusion', 'cout_resultat', 'resultats', 'depense', 'impressions', 'reactions', 'commentaires', 'partages', 'enregistrements', 'conversations', 'appels', 'clics_lien', 'ctr'] },
  { cle: 'appels', nom: 'Appels', colonnes: ['diffusion', 'cout_resultat', 'resultats', 'depense', 'impressions', 'appels', 'appels_20s', 'appels_60s', 'cout_appel_60s', 'clics_lien', 'ctr'] },
  { cle: 'video', nom: 'Vidéo', colonnes: ['diffusion', 'cout_resultat', 'resultats', 'depense', 'impressions', 'vues_3s', 'accroche', 'thruplays', 'cout_thruplay', 'tenue', 'p25', 'p50', 'p75', 'p95', 'p100'] },
]
export const PREREGLAGE_DEFAUT = 'performance'

// Une ancienne colonne qui en donnait plusieurs, et les colonnes qu'elle donne aujourd'hui : un choix enregistré avant le
// 21/12/2026 (préréglage, colonnes d'un client, colonnes cachées) garde ses cinq colonnes.
export const ANCIENNES_COLONNES: Record<string, string[]> = { video_pct: ['p25', 'p50', 'p75', 'p95', 'p100'] }
export const deplier = (cles: unknown[]): unknown[] => cles.flatMap((c) => (typeof c === 'string' && ANCIENNES_COLONNES[c]) || [c])

// ---------- Mes indicateurs ----------

// Ce qu'une formule peut utiliser : des nombres qui s'additionnent d'une ligne à l'autre.
export const MESURES: [string, string, boolean][] = [
  ['depense', 'Montant dépensé', false],
  ['impressions', 'Impressions', false],
  ['couverture', 'Couverture', false],
  ['resultats', 'Résultats', false],
  ['clics', 'Clics (tous)', false],
  ['clics_lien', 'Clics sur le lien', false],
  ['lectures', 'Lectures de la vidéo', true],
  ['vues_3s', 'Vues de 3 secondes', true],
  ['thruplays', 'ThruPlays', true],
  ['p25', 'Vidéo vue à 25 %', true],
  ['p50', 'Vidéo vue à 50 %', true],
  ['p75', 'Vidéo vue à 75 %', true],
  ['p95', 'Vidéo vue à 95 %', true],
  ['p100', 'Vidéo vue à 100 %', true],
  ['reactions', 'Réactions', true],
  ['commentaires', 'Commentaires', true],
  ['partages', 'Partages', true],
  ['enregistrements', 'Enregistrements', true],
  ['conversations', 'Conversations', true],
  ['appels', 'Appels', true],
  ['appels_20s', 'Appels de 20 s', true],
  ['appels_60s', 'Appels d’une minute', true],
  ['interactions_publication', 'Interactions avec la publication', true],
  ['jaime_page', 'J’aime la Page', true],
  ['nouveaux_contacts', 'Nouveaux contacts de messagerie', true],
  ['vues_destination', 'Vues de page de destination', true],
  ['prospects', 'Prospects', true],
  ['achats', 'Achats', true],
  ['inscriptions', 'Inscriptions terminées', true],
]
const MESURE_PLUS = new Set(MESURES.filter(([, , p]) => p).map(([c]) => c))

// Le catalogue d'une plateforme : ses colonnes, ses préréglages et ce que ses formules peuvent utiliser. Celui de Meta par
// défaut ; TikTok a le sien (colonnes-tiktok.ts, lot E, maquette validée le 25/12/2026), avec ce que TikTok donne.
export type Catalogue = { colonnes: Colonne[]; prereglages: Prereglage[]; mesures: [string, string, boolean][] }
export const CATALOGUE_META: Catalogue = { colonnes: COLONNES, prereglages: PREREGLAGES, mesures: MESURES }
const cartes = new WeakMap<Catalogue, { colonne: Map<string, Colonne>; mesure: Map<string, string> }>()
function carte(cat: Catalogue) {
  let c = cartes.get(cat)
  if (!c) {
    c = { colonne: cat === CATALOGUE_META ? PAR_CLE : new Map(cat.colonnes.map((x) => [x.cle, x])), mesure: new Map(cat.mesures.map(([k, n]) => [k, n])) }
    cartes.set(cat, c)
  }
  return c
}

export type Jeton = { t: 'm'; c: string } | { t: 'o'; c: '+' | '-' | '*' | '/' | '(' | ')' }
export type FormatIndicateur = 'nombre' | 'pourcentage' | 'dollars'
export type Indicateur = { id: string; nom: string; formule: Jeton[]; format: FormatIndicateur; description: string }
export const SIGNES: Record<string, string> = { '+': '+', '-': '−', '*': '×', '/': '÷', '(': '(', ')': ')' }

// Une formule venue de la base ou du navigateur : rien d'autre que des indicateurs connus et des signes, 40 au plus.
export function lireFormule(v: unknown, cat: Catalogue = CATALOGUE_META): Jeton[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > 40) return null
  const noms = carte(cat).mesure
  const jetons: Jeton[] = []
  for (const x of v) {
    if (!x || typeof x !== 'object') return null
    const { t, c } = x as { t?: unknown; c?: unknown }
    if (t === 'm' && typeof c === 'string' && noms.has(c)) jetons.push({ t: 'm', c })
    else if (t === 'o' && typeof c === 'string' && c in SIGNES) jetons.push({ t: 'o', c: c as '+' })
    else return null
  }
  return jetons
}
export const direFormule = (f: Jeton[], cat: Catalogue = CATALOGUE_META) => f.map((j) => (j.t === 'm' ? (carte(cat).mesure.get(j.c) ?? j.c) : SIGNES[j.c])).join(' ')
export const formuleDemandePlus = (f: Jeton[]) => f.some((j) => j.t === 'm' && MESURE_PLUS.has(j.c))

// Le résultat d'une formule sur une ligne. Vide si la formule est mal écrite, si un indicateur manque sur cette ligne
// (la couverture sur une période, par exemple) ou si on divise par zéro.
export function calculer(f: Jeton[], valeur: (mesure: string, rang: number) => number | null): number | null {
  const PRIORITE: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2 }
  const sortie: (number | string)[] = []
  const pile: string[] = []
  let attendValeur = true
  for (const [rang, j] of f.entries()) {
    if (j.t === 'm') {
      if (!attendValeur) return null
      const v = valeur(j.c, rang)
      if (v === null || !Number.isFinite(v)) return null
      sortie.push(v)
      attendValeur = false
    } else if (j.c === '(') {
      if (!attendValeur) return null
      pile.push('(')
    } else if (j.c === ')') {
      if (attendValeur) return null
      while (pile.length && pile[pile.length - 1] !== '(') sortie.push(pile.pop()!)
      if (pile.pop() !== '(') return null
    } else {
      if (attendValeur) return null
      while (pile.length && pile[pile.length - 1] !== '(' && PRIORITE[pile[pile.length - 1]] >= PRIORITE[j.c]) sortie.push(pile.pop()!)
      pile.push(j.c)
      attendValeur = true
    }
  }
  if (attendValeur) return null
  while (pile.length) {
    const o = pile.pop()!
    if (o === '(') return null
    sortie.push(o)
  }
  const nombres: number[] = []
  for (const x of sortie) {
    if (typeof x === 'number') nombres.push(x)
    else {
      const b = nombres.pop()
      const a = nombres.pop()
      if (a === undefined || b === undefined) return null
      if (x === '/' && b === 0) return null
      nombres.push(x === '+' ? a + b : x === '-' ? a - b : x === '*' ? a * b : a / b)
    }
  }
  return nombres.length === 1 && Number.isFinite(nombres[0]) ? nombres[0] : null
}

// La valeur d'un indicateur, écrite dans son format : un nombre, un pourcentage ou des dollars.
export function direIndicateur(v: number, format: FormatIndicateur) {
  if (format === 'pourcentage') return `${decimal(v * 100)} %`
  if (format === 'dollars') return enDollarsSiPossible(v, 'USD', v, true).dit
  return Math.abs(v) >= 100 || Number.isInteger(v) ? nombre(v) : decimal(v)
}

// La formule est bien écrite (un indicateur, un signe, un indicateur…, parenthèses fermées) : elle se calcule avec des
// nombres qui ne s'annulent jamais entre eux, pour ne pas prendre une division par zéro pour une faute d'écriture.
export const formuleComplete = (f: Jeton[]) => calculer(f, (_, rang) => Math.sqrt(rang + 2)) !== null

// ---------- Ce qui est affiché ----------

export type MonPrereglage = { id: string; nom: string; colonnes: string[] }
export type ReglagesColonnes = { prereglage: string; colonnes: string[] }
export const cleIndicateur = (id: string) => `i:${id}`

// Les colonnes d'une liste qui existent encore (une colonne de Rubis, ou un de mes indicateurs), sans doublon, 40 au plus.
export function colonnesValables(cles: unknown, indicateurs: Indicateur[], cat: Catalogue = CATALOGUE_META): string[] {
  if (!Array.isArray(cles)) return []
  const miens = new Set(indicateurs.map((i) => cleIndicateur(i.id)))
  const connues = carte(cat).colonne
  return [...new Set(deplier(cles).filter((c): c is string => typeof c === 'string' && (connues.has(c) || miens.has(c))))].slice(0, 40)
}

// Le préréglage en cours : son nom dans la pilule, et ses colonnes dans l'ordre.
export function colonnesAffichees(reglages: ReglagesColonnes, miens: MonPrereglage[], indicateurs: Indicateur[], cat: Catalogue = CATALOGUE_META): { prereglage: string; nom: string; cles: string[] } {
  const defaut = cat.prereglages[0]
  const rubis = cat.prereglages.find((p) => p.cle === reglages.prereglage)
  if (rubis) return { prereglage: rubis.cle, nom: rubis.nom, cles: rubis.colonnes }
  const mien = reglages.prereglage.startsWith('p:') ? miens.find((p) => `p:${p.id}` === reglages.prereglage) : null
  const cles = colonnesValables(mien ? mien.colonnes : reglages.prereglage === 'libre' ? reglages.colonnes : [], indicateurs, cat)
  if (cles.length === 0) return { prereglage: defaut.cle, nom: defaut.nom, cles: defaut.colonnes }
  return mien ? { prereglage: `p:${mien.id}`, nom: mien.nom, cles } : { prereglage: 'libre', nom: 'Personnalisé', cles }
}

// Une colonne du tableau, une fois un choix à plusieurs colonnes (« titres ») déplié et les colonnes d'un autre niveau retirées.
export type ColonneTableau = { cle: string; nom: string; droite: boolean; indicateur?: Indicateur }
export function colonnesDuTableau(cles: string[], niveau: NiveauColonne, indicateurs: Indicateur[], cat: Catalogue = CATALOGUE_META): ColonneTableau[] {
  const parId = new Map(indicateurs.map((i) => [cleIndicateur(i.id), i]))
  const connues = carte(cat).colonne
  return cles.flatMap((cle): ColonneTableau[] => {
    const ind = parId.get(cle)
    if (ind) return [{ cle, nom: ind.nom, droite: true, indicateur: ind }]
    const c = connues.get(cle)
    if (!c || (c.niveaux && !c.niveaux.includes(niveau))) return []
    return c.titres ? c.titres.map(([k, nom]) => ({ cle: k, nom, droite: true })) : [{ cle: c.cle, nom: c.nom, droite: c.droite }]
  })
}
export const demandePlus = (cles: string[], indicateurs: Indicateur[]) => cles.some((cle) => PAR_CLE.get(cle)?.plus || indicateurs.some((i) => cleIndicateur(i.id) === cle && formuleDemandePlus(i.formule)))
export const nomColonne = (cle: string, indicateurs: Indicateur[], cat: Catalogue = CATALOGUE_META) => carte(cat).colonne.get(cle)?.nom ?? indicateurs.find((i) => cleIndicateur(i.id) === cle)?.nom ?? cle
