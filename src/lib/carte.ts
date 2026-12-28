import { lireZone } from './ads'
import { PAYS_CARTE, NOMS_PAYS, chefLieu, codePays, coordonneesVille, nomWilaya, wilayaDeLaCarte } from './carte-villes'
import { ligneCampagne, type LigneCampagne } from './colonnes-client'
import type { BudgetClient, MesAds } from './espace-client'
import { nombre } from './format'
import { ASSEZ, composer, type QuiRepondLu } from './qui-repond'

// La carte animée de la page Ads (maquette validée le 21/12/2026, elle remplace « Répartition du budget ») : ce que la base
// rend (fonctions carte_ciblage et qui_repond), mis en forme pour la carte. Ce fichier ne lit rien : le serveur compose,
// le navigateur dessine (components/CarteAds). Rien en dollars, ni coût, ni compte pub, ni nom d'audience.

// ---------- Ce que la base rend ----------

export type VilleLue = { nom: string | null; region: string | null; pays: string | null; rayon: number | null; unite: string | null }
export type EnsembleLu = {
  pays: string[]
  regions: string[]
  villes: VilleLue[]
  lieux: string[]
  age_min: number | null
  age_max: number | null
  genres: number[]
  interets: boolean
  audiences: boolean
  advantage: boolean
  plateformes: string[]
  appareils: string[]
  horaires: boolean
}
export type CampagneLue = { id: string; plateforme: string; zone: string; sur_meta: boolean; ensembles: EnsembleLu[] }
export type CarteLue = { campagnes: CampagneLue[]; emplacements: [string, number][] }

const texte = (v: unknown) => (typeof v === 'string' ? v : '')
const textes = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const nombreOuRien = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

export function lireCarteLue(data: unknown): CarteLue | null {
  if (!data || typeof data !== 'object') return null
  const d = data as { campagnes?: unknown; emplacements?: unknown }
  const campagnes = (Array.isArray(d.campagnes) ? d.campagnes : []).map((c: Record<string, unknown>) => ({
    id: texte(c.id),
    plateforme: texte(c.plateforme),
    zone: texte(c.zone),
    sur_meta: c.sur_meta === true,
    ensembles: (Array.isArray(c.ensembles) ? c.ensembles : []).map((e: Record<string, unknown>) => ({
      pays: textes(e.pays),
      regions: textes(e.regions),
      villes: (Array.isArray(e.villes) ? e.villes : []).map((v: Record<string, unknown>) => ({ nom: texte(v.nom) || null, region: texte(v.region) || null, pays: texte(v.pays) || null, rayon: nombreOuRien(v.rayon), unite: texte(v.unite) || null })),
      lieux: textes(e.lieux),
      age_min: nombreOuRien(e.age_min),
      age_max: nombreOuRien(e.age_max),
      genres: (Array.isArray(e.genres) ? e.genres : []).map(Number).filter(Number.isFinite),
      interets: e.interets === true,
      audiences: e.audiences === true,
      advantage: e.advantage === true,
      plateformes: textes(e.plateformes),
      appareils: textes(e.appareils),
      horaires: e.horaires === true,
    })),
  }))
  const emplacements = (Array.isArray(d.emplacements) ? d.emplacements : []).flatMap((x): [string, number][] => (Array.isArray(x) && typeof x[0] === 'string' && Number(x[1]) > 0 ? [[x[0], Number(x[1])]] : []))
  return { campagnes, emplacements }
}

// ---------- Ce que la carte dessine ----------

export type Regle = [string, string] | [string, string, string]
export type LigneCarte = { nom: string; detail?: string; part: number; couleur: string }
// Les points d'une wilaya : sa part, sa couleur (celle de sa ligne de légende), et son chef-lieu, où ils se resserrent.
export type PointsWilaya = { wilaya: string; nom: string; poids: number; couleur: string; legende: number; chefLieu: [number, number] | null }
// Une zone ciblée : l'Algérie, d'autres pays (leur numéro sur la carte du monde), des wilayas, des villes et leur rayon.
export type ZoneCarte = {
  nom: string
  detail: string
  // Le nombre de ses campagnes (page « Votre audience » du rapport).
  campagnes?: number
  forme: 'cercle' | 'wilaya' | 'deux' | 'pays'
  algerie: boolean
  pays: string[]
  wilayas: string[]
  cercles: { centre: [number, number]; km: number }[]
}
export type Carte = {
  budget: string
  tuiles: { v: string; l: string }[]
  zones: ZoneCarte[]
  qui: string
  // « de » : ce dont les parts sont faites (« appels », ou « clics » quand Meta ne donne pas le résultat par wilaya).
  wilayas: { titre: string; de?: string; lignes: LigneCarte[]; points: PointsWilaya[] } | null
  public: { titre: string; regles: Regle[]; lignes: LigneCarte[] } | null
  emplacements: { titre: string; regles: Regle[]; lignes: LigneCarte[] } | null
  heures: { titre: string; regles: Regle[]; parts: number[]; creneau: string } | null
}

// Les couleurs : les cinq premières de la palette, puis « Autres » en gris.
export const COULEURS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b']
export const GRIS = '#7a8499'
const TRANCHES = ['18-24', '25-34', '35-44', '45-54', '55-64', '65+']
const BLEUS = ['#d6e8fc', '#b6d5f8', '#6aabf1', '#338ced', '#1b64be', '#0f4a91']
const ORANGES = ['#fde3d3', '#fbc4a4', '#f8a77a', '#e76624', '#c24f15', '#9a3d0f']
function couleurAge(nom: string) {
  const m = /^(Hommes|Femmes) (\S+)$/.exec(nom)
  const i = m ? TRANCHES.indexOf(m[2]) : -1
  return m && i >= 0 ? (m[1] === 'Hommes' ? BLEUS : ORANGES)[i] : GRIS
}

// Des parts entières qui font 100 : la méthode du plus fort reste.
export function partsEntieres(valeurs: number[]): number[] {
  const total = valeurs.reduce((s, v) => s + v, 0)
  if (total <= 0) return valeurs.map(() => 0)
  const brutes = valeurs.map((v) => (v * 100) / total)
  const parts = brutes.map(Math.floor)
  let reste = 100 - parts.reduce((s, v) => s + v, 0)
  for (const [, i] of brutes.map((b, i) => [b - Math.floor(b), i] as const).sort((a, b) => b[0] - a[0])) {
    if (reste <= 0) break
    parts[i] += 1
    reste -= 1
  }
  return parts
}

// « a », « a et b », « a, b et c ».
const enListe = (l: string[]) => (l.length <= 1 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}`)
// « de Chlef », « d’Alger ».
const de = (nom: string) => (/^[aeiouyàâäéèêëîïôöùûüh]/i.test(nom) ? `d’${nom}` : `de ${nom}`)
const pluriel = (n: number, mot: string, mots = `${mot}s`) => `${nombre(n)} ${n > 1 ? mots : mot}`

// ---------- Les zones ciblées ----------

type Lieux = { pays: Set<string>; wilayas: Set<string>; autres: Set<string>; villes: Map<string, { nom: string; km: number | null; centre: [number, number] | null; region: string | null }> }
const lieuxVides = (): Lieux => ({ pays: new Set(), wilayas: new Set(), autres: new Set(), villes: new Map() })

function lieuxDeMeta(e: EnsembleLu): Lieux {
  const l = lieuxVides()
  for (const p of e.pays) l.pays.add(p.toUpperCase())
  for (const r of e.regions) {
    const w = wilayaDeLaCarte(r)
    if (w) l.wilayas.add(w)
    else l.autres.add(r.replace(/ (Province|Wilaya)$/i, ''))
  }
  for (const v of e.villes) {
    if (!v.nom) continue
    const km = v.rayon === null ? null : Math.round(v.unite === 'mile' ? v.rayon * 1.609 : v.rayon)
    l.villes.set(`${v.nom}|${km ?? ''}`, { nom: v.nom === 'Algiers' ? 'Alger' : v.nom, km, centre: coordonneesVille(v.nom), region: v.region })
  }
  return l
}

// La zone écrite dans Rubis (« Algérie », « Alger, Blida, sauf Oran ») : les lieux inclus.
function lieuxDeRubis(zone: string): Lieux {
  const l = lieuxVides()
  for (const nom of lireZone(zone).inclus) {
    const w = wilayaDeLaCarte(nom)
    const p = w ? null : codePays(nom)
    if (w) l.wilayas.add(w)
    else if (p) l.pays.add(p)
  }
  return l
}

const cleDe = (l: Lieux) =>
  [...[...l.pays].map((p) => `P:${p}`), ...[...l.wilayas].map((w) => `W:${w}`), ...[...l.autres].map((a) => `A:${a}`), ...[...l.villes.keys()].map((v) => `V:${v}`)].sort().join(';')

function nomDeZone(l: Lieux): string {
  const parties: string[] = []
  if (l.pays.size) parties.push(l.pays.size === 1 && l.pays.has('DZ') ? 'Algérie entière' : enListe([...l.pays].map((p) => NOMS_PAYS[p] ?? p)))
  const wilayas = [...[...l.wilayas].map(nomWilaya), ...l.autres].sort((a, b) => a.localeCompare(b, 'fr'))
  if (wilayas.length === 1) parties.push(`Wilaya ${de(wilayas[0])}`)
  else if (wilayas.length >= 2 && wilayas.length <= 3) parties.push(`Wilayas ${enListe(wilayas.map(de))}`)
  else if (wilayas.length > 3) parties.push(pluriel(wilayas.length, 'wilaya'))
  const villes = [...l.villes.values()]
  if (villes.length === 1) parties.push(villes[0].km ? `${villes[0].nom} et ${villes[0].km} km autour` : villes[0].nom)
  else if (villes.length > 1) parties.push(`${pluriel(villes.length, 'ville')} et leurs alentours`)
  return parties.join(' + ')
}

function formeDe(l: Lieux): ZoneCarte['forme'] {
  if (l.pays.size) return 'pays'
  const w = l.wilayas.size + l.autres.size
  if (w === 0) return 'cercle'
  return w === 1 && l.villes.size === 0 ? 'wilaya' : 'deux'
}

function zonesCiblees(lue: CarteLue, ads: MesAds): ZoneCarte[] {
  const groupes = new Map<string, { l: Lieux; campagnes: Set<string>; plateformes: Set<string> }>()
  const ajouter = (l: Lieux, campagne: string, plateforme: string) => {
    const cle = cleDe(l)
    if (!cle) return
    const g = groupes.get(cle) ?? { l, campagnes: new Set<string>(), plateformes: new Set<string>() }
    g.campagnes.add(campagne)
    if (plateforme) g.plateformes.add(plateforme)
    groupes.set(cle, g)
  }
  for (const c of lue.campagnes) {
    if (c.sur_meta && c.ensembles.length) for (const e of c.ensembles) ajouter(lieuxDeMeta(e), c.id, c.plateforme || 'Meta')
    else if (c.zone) ajouter(lieuxDeRubis(c.zone), c.id, c.plateforme)
  }
  const lignes = new Map(ads.campagnes.map((c) => [c.id, ligneCampagne(c, ads.budgets)]))
  const rang = { cercle: 0, wilaya: 1, deux: 2, pays: 3 }
  const zones = [...groupes.values()].map(({ l, campagnes, plateformes }) => {
    // Le résultat de la zone, quand ses campagnes comptent toutes la même chose et qu'il s'additionne (pas la couverture).
    const ls = [...campagnes].map((id) => lignes.get(id)).filter((x): x is LigneCampagne => x !== undefined)
    const memes = ls.length === campagnes.size && ls.length > 0 && ls.every((x) => x.lancee && !x.objectif?.cpm && x.resultats === ls[0].resultats)
    const somme = memes ? ls.reduce((s, x) => s + x.c.resultat, 0) : 0
    const base = pluriel(campagnes.size, 'campagne')
    const detail = somme > 0 ? `${base} · ${nombre(somme)} ${ls[0].resultats}` : plateformes.size > 1 ? `${base}, ${enListe([...plateformes])}` : base
    const cercles = [...l.villes.values()].flatMap((v) => (v.centre && v.km ? [{ centre: v.centre, km: v.km }] : []))
    // Une ville que la carte ne connaît pas : sa wilaya, à la place du cercle.
    const deVilles = [...l.villes.values()].flatMap((v) => (v.centre && v.km ? [] : v.region ? [wilayaDeLaCarte(v.region)].filter((w): w is string => !!w) : []))
    const zone: ZoneCarte = {
      nom: nomDeZone(l),
      detail,
      campagnes: campagnes.size,
      forme: formeDe(l),
      algerie: l.pays.has('DZ'),
      pays: [...l.pays].filter((p) => p !== 'DZ').flatMap((p) => (PAYS_CARTE[p] ? [PAYS_CARTE[p]] : [])),
      wilayas: [...new Set([...l.wilayas, ...deVilles])],
      cercles,
    }
    return { zone, km: Math.min(...[...l.villes.values()].map((v) => v.km ?? 999), 999), n: l.wilayas.size + l.autres.size }
  })
  return zones.sort((a, b) => rang[a.zone.forme] - rang[b.zone.forme] || a.km - b.km || a.n - b.n || a.zone.nom.localeCompare(b.zone.nom, 'fr')).map((x) => x.zone)
}

// « Qui : les personnes qui y vivent ou y passent. » D'après les types de lieux de Meta (domicile, de passage récent…).
function quiDe(ensembles: EnsembleLu[]): string {
  if (ensembles.length === 0) return ''
  const passent = ensembles.some((e) => e.lieux.some((x) => x !== 'home'))
  const vivent = ensembles.some((e) => e.lieux.length === 0 || e.lieux.includes('home'))
  if (vivent && passent) return 'Qui : les personnes qui y vivent ou y passent.'
  return passent ? 'Qui : les personnes de passage.' : 'Qui : les personnes qui y vivent.'
}

// ---------- Les wilayas : la part des résultats, ou des clics ----------

function wilayasDe(q: QuiRepondLu, resultats: string): Carte['wilayas'] {
  const somme = (l: [string, number][] | undefined) => (l ?? []).reduce((s, [, n]) => s + Number(n), 0)
  const parResultats = somme(q.regions) >= ASSEZ
  const lues = parResultats ? q.regions : somme(q.regions_clics) >= ASSEZ ? (q.regions_clics ?? []) : null
  if (!lues) return null
  const parWilaya = new Map<string, number>()
  let ailleurs = 0
  for (const [cle, n] of lues) {
    const w = wilayaDeLaCarte(String(cle))
    if (w) parWilaya.set(w, (parWilaya.get(w) ?? 0) + Number(n))
    else ailleurs += Number(n)
  }
  const triees = [...parWilaya.entries()].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
  if (triees.length === 0) return null
  const tete = triees.slice(0, 5)
  const reste = triees.slice(5).reduce((s, [, n]) => s + n, 0) + ailleurs
  const parts = partsEntieres([...tete.map(([, n]) => n), reste])
  const lignes: LigneCarte[] = tete.map(([w], i) => ({ nom: nomWilaya(w), part: parts[i], couleur: COULEURS[i] })).filter((l) => l.part > 0)
  if (parts[tete.length] > 0) lignes.push({ nom: 'Autres', part: parts[tete.length], couleur: GRIS })
  const total = triees.reduce((s, [, n]) => s + n, 0) + ailleurs
  const points = triees.map(([w, n], i): PointsWilaya => ({ wilaya: w, nom: nomWilaya(w), poids: n / total, couleur: i < 5 ? COULEURS[i] : GRIS, legende: i < 5 ? i : tete.length, chefLieu: chefLieu(w) }))
  return { titre: `Part des ${parResultats ? resultats : 'clics'}, par wilaya`, de: parResultats ? resultats : 'clics', lignes, points }
}

// ---------- Les emplacements : la part des affichages sur Meta ----------

const EMPLACEMENT: [RegExp, string, string][] = [
  [/^facebook\|feed$/, 'Fil Facebook', 'fil Facebook'],
  [/^instagram\|(feed|instagram_feed)$/, 'Fil Instagram', 'fil Instagram'],
  [/^instagram\|.*reels/, 'Reels Instagram', 'Reels Instagram'],
  [/^facebook\|.*reels/, 'Reels Facebook', 'Reels Facebook'],
  [/\|.*(stor(y|ies)|status)/, 'Stories', 'stories'],
  [/^facebook\|marketplace/, 'Marketplace', 'Marketplace'],
  [/^facebook\|instream_video/, 'Vidéos Facebook', 'vidéos Facebook'],
  [/\|.*search/, 'Recherche', 'recherche'],
  [/^threads\|/, 'Threads', 'Threads'],
  [/^audience_network\|/, 'Audience Network', 'Audience Network'],
  [/^messenger\|/, 'Messenger', 'Messenger'],
  [/^whatsapp\|/, 'WhatsApp', 'WhatsApp'],
  [/\|instagram_explore/, 'Explorer Instagram', 'Explorer Instagram'],
  [/\|.*profile/, 'Profils', 'profils'],
]
const PLATEFORMES: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram', messenger: 'Messenger', whatsapp: 'WhatsApp', threads: 'Threads', audience_network: 'Audience Network' }

function emplacementsDe(lues: [string, number][]): LigneCarte[] | null {
  const total = lues.reduce((s, [, n]) => s + n, 0)
  if (total < 1000) return null
  const parNom = new Map<string, { n: number; liste: string; plateformes: Set<string> }>()
  for (const [cle, n] of lues) {
    const trouve = EMPLACEMENT.find(([re]) => re.test(cle))
    const [nom, liste] = trouve ? [trouve[1], trouve[2]] : ['Autres emplacements', 'autres']
    const x = parNom.get(nom) ?? { n: 0, liste, plateformes: new Set<string>() }
    x.n += n
    const p = PLATEFORMES[cle.split('|')[0]]
    if (p) x.plateformes.add(p)
    parNom.set(nom, x)
  }
  const triees = [...parNom.entries()].sort((a, b) => b[1].n - a[1].n)
  const autres = triees.filter(([nom]) => nom === 'Autres emplacements')
  const connues = triees.filter(([nom]) => nom !== 'Autres emplacements')
  const tete = connues.slice(0, 5)
  const queue = [...connues.slice(5), ...autres]
  const parts = partsEntieres([...tete.map(([, x]) => x.n), queue.reduce((s, [, x]) => s + x.n, 0)])
  const lignes: LigneCarte[] = tete.map(([nom, x], i) => ({
    nom,
    ...(nom === 'Stories' && x.plateformes.size ? { detail: enListe([...x.plateformes].sort((a, b) => (a === 'Instagram' ? -1 : b === 'Instagram' ? 1 : 0))) } : {}),
    part: parts[i],
    couleur: COULEURS[i],
  }))
  if (queue.length && parts[tete.length] > 0) {
    const liste = enListe(queue.map(([, x]) => x.liste).slice(0, 4))
    lignes.push({ nom: 'Autres', detail: liste.charAt(0).toUpperCase() + liste.slice(1), part: parts[tete.length], couleur: GRIS })
  }
  return lignes.filter((l) => l.part > 0)
}

// ---------- Le ciblage, en clair ----------

const ans = (a: number, b: number) => `${a} à ${b >= 65 ? '65+' : b} ans`
function reglesPublic(ensembles: EnsembleLu[]): Regle[] {
  if (ensembles.length === 0) return []
  const tranches = new Map<string, number>()
  for (const e of ensembles) {
    const t = ans(e.age_min ?? 18, e.age_max ?? 65)
    tranches.set(t, (tranches.get(t) ?? 0) + 1)
  }
  const [principale, ...autres] = [...tranches.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t)
  const regles: Regle[] = [autres.length ? ['Âge', principale, `Certaines campagnes : ${autres.slice(0, 2).join(' ; ')}`] : ['Âge', principale]]
  const genres = new Set(ensembles.map((e) => (e.genres.length === 1 ? e.genres[0] : 0)))
  regles.push(['Genre', genres.size > 1 ? 'Selon la campagne' : genres.has(1) ? 'Hommes' : genres.has(2) ? 'Femmes' : 'Hommes et femmes'])
  regles.push(['Intérêts', ensembles.some((e) => e.interets) ? 'Centres d’intérêt choisis' : 'Aucun, ciblage large'])
  const avantage = ensembles.filter((e) => e.advantage).length
  const audiences = ensembles.some((e) => e.audiences)
  if (avantage || audiences) {
    const valeur = avantage === ensembles.length ? 'Advantage+ de Meta' : avantage ? 'Advantage+ sur certaines campagnes' : 'Audiences personnalisées'
    regles.push(avantage && audiences ? ['Audience', valeur, 'Avec des audiences personnalisées'] : ['Audience', valeur])
  }
  return regles
}

const ORDRE_PLATEFORMES = ['Facebook', 'Instagram', 'Messenger', 'WhatsApp', 'Threads', 'Audience Network']
function reglesEmplacements(ensembles: EnsembleLu[], ailleurs: string[]): Regle[] {
  const regles: Regle[] = []
  const meta = new Set(ensembles.flatMap((e) => e.plateformes.map((p) => PLATEFORMES[p]).filter((p): p is string => !!p)))
  const plateformes = [...ORDRE_PLATEFORMES.filter((p) => meta.has(p)), ...ailleurs]
  if (plateformes.length) regles.push(['Plateformes', plateformes.join(', ')])
  const avec = ensembles.filter((e) => e.appareils.length > 0)
  if (avec.length) {
    const mobile = avec.filter((e) => e.appareils.includes('mobile') && !e.appareils.includes('desktop')).length
    const ordinateur = avec.filter((e) => e.appareils.includes('desktop') && !e.appareils.includes('mobile')).length
    if (mobile === avec.length) regles.push(['Appareils', 'Mobile'])
    else if (ordinateur === avec.length) regles.push(['Appareils', 'Ordinateur'])
    else if (mobile) regles.push(['Appareils', 'Mobile et ordinateur', 'Certaines campagnes : mobile seulement'])
    else regles.push(['Appareils', 'Mobile et ordinateur'])
  }
  return regles
}

// ---------- La carte d'un budget ----------

export function composerCarte(lue: CarteLue | null, qui: QuiRepondLu | null, ads: MesAds, budget: BudgetClient, nomBudget: string): Carte | null {
  const q = qui ? composer(qui) : null
  const resultats = q?.resultats ?? 'résultats'
  const campagnes = ads.campagnes.filter((c) => c.budget_id === budget.id && c.etat !== 'alancer')
  const ensembles = (lue?.campagnes ?? []).flatMap((c) => (c.sur_meta ? c.ensembles : []))
  const zones = lue ? zonesCiblees(lue, ads) : []
  const wilayas = qui ? wilayasDe(qui, resultats) : null
  // Une carte de l'Algérie : il lui faut des wilayas touchées, ou une zone en Algérie.
  if (!wilayas && !zones.some((z) => z.algerie || z.wilayas.length || z.cercles.length)) return null

  const ailleurs = [...new Set(campagnes.map((c) => c.plateforme).filter((p) => p && p !== 'Meta'))]
  const lignesAges = q?.ageGenre?.map((b) => ({ nom: b.nom, part: b.pct, couleur: couleurAge(b.nom) })) ?? []
  const regles = reglesPublic(ensembles)
  const lignesEmplacements = lue ? emplacementsDe(lue.emplacements) : null
  const nWilayas = wilayas?.points.length ?? 0
  const plateformes = [...new Set(campagnes.map((c) => c.plateforme).filter(Boolean))]

  const tuiles = [
    nWilayas ? { v: nombre(nWilayas), l: nWilayas > 1 ? 'wilayas touchées' : 'wilaya touchée' } : { v: nombre(zones.length), l: zones.length > 1 ? 'zones ciblées' : 'zone ciblée' },
    { v: nombre(campagnes.length), l: `${campagnes.length > 1 ? 'campagnes' : 'campagne'}${plateformes.length ? `, ${enListe(plateformes)}` : ''}` },
    ...(q && q.total > 0 ? [{ v: nombre(q.total), l: `${resultats} sur Meta` }] : []),
  ]
  return {
    budget: nomBudget,
    tuiles,
    zones,
    qui: quiDe(ensembles),
    wilayas,
    public: lignesAges.length || regles.length ? { titre: `Part des ${resultats}`, regles, lignes: lignesAges } : null,
    emplacements: lignesEmplacements?.length ? { titre: 'Part des affichages sur Meta', regles: reglesEmplacements(ensembles, ailleurs), lignes: lignesEmplacements } : null,
    heures: q?.heures
      ? { titre: `Quand les ${resultats} arrivent`, regles: ensembles.length ? [['Horaires', ensembles.some((e) => e.horaires) ? 'Certaines heures seulement' : 'Toute la journée']] : [], parts: q.heures.parts, creneau: q.heures.creneau.replace(/\.$/, '') }
      : null,
  }
}

// ---------- La page « Votre audience » du rapport (proposition validée par Ahmad le 27/12/2026) ----------

// La carte de la page Ads, en tableaux, pour les campagnes du rapport et sa période : où (les zones ciblées, et la part des
// clics ou des résultats quand une zone est faite de wilayas), qui a été ciblé, et qui a répondu (âge et genre).
export type TuileAudience = { valeur: string; label: string; note: string }
export type AudienceRapport = {
  tuiles: TuileAudience[]
  zones: { nom: string; campagnes: number; part: number | null }[]
  // Ce dont la colonne « Part » est faite : « clics », « appels » ; vide quand aucune zone n'en a.
  partDe: string
  regles: Regle[]
  public: { titre: string; lignes: { nom: string; part: number }[] } | null
}

const QUI_A: Record<string, string> = {
  appels: 'Qui a appelé',
  conversations: 'Qui vous a écrit',
  prospects: 'Qui a laissé ses coordonnées',
  achats: 'Qui a acheté',
  inscriptions: 'Qui s’est inscrit',
}
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
// « Chlef », « Chlef, Oran et Alger », « Chlef, Oran, Alger et 4 autres ».
const premiers = (noms: string[]) => (noms.length <= 3 ? enListe(noms) : `${noms.slice(0, 3).join(', ')} et ${pluriel(noms.length - 3, 'autre')}`)

export function composerAudience(lue: CarteLue | null, qui: QuiRepondLu | null, ads: MesAds): AudienceRapport | null {
  const q = qui ? composer(qui) : null
  const resultats = q?.resultats ?? 'résultats'
  const campagnes = ads.campagnes.filter((c) => c.etat !== 'alancer')
  const ensembles = (lue?.campagnes ?? []).flatMap((c) => (c.sur_meta ? c.ensembles : []))
  const zonesLues = lue ? zonesCiblees(lue, ads) : []
  const wilayas = qui ? wilayasDe(qui, resultats) : null
  const regles = reglesPublic(ensembles)
  const lignes = (q?.ageGenre ?? []).map((b) => ({ nom: b.nom, part: b.pct }))
  if (!zonesLues.length && !wilayas && !regles.length && !lignes.length) return null
  const poids = new Map((wilayas?.points ?? []).map((p) => [p.wilaya, p.poids]))
  const zones = zonesLues.map((z) => ({
    nom: z.nom,
    campagnes: z.campagnes ?? 0,
    part: wilayas && z.wilayas.length && !z.pays.length && !z.algerie ? Math.round(z.wilayas.reduce((s, w) => s + (poids.get(w) ?? 0), 0) * 100) : null,
  }))
  const touchees = (wilayas?.points ?? []).map((p) => p.nom)
  const plateformes = [...new Set(campagnes.map((c) => c.plateforme).filter(Boolean))]
  const tuiles: TuileAudience[] = [
    touchees.length
      ? { valeur: nombre(touchees.length), label: touchees.length > 1 ? 'Wilayas touchées' : 'Wilaya touchée', note: premiers(touchees) }
      : { valeur: nombre(zones.length), label: zones.length > 1 ? 'Zones ciblées' : 'Zone ciblée', note: premiers(zones.map((z) => z.nom)) },
    { valeur: nombre(campagnes.length), label: campagnes.length > 1 ? 'Campagnes' : 'Campagne', note: enListe(plateformes) },
  ]
  if (q && q.total > 0) tuiles.push({ valeur: nombre(q.total), label: `${majuscule(resultats)} sur Meta`, note: qui?.campagnes ? pluriel(qui.campagnes, 'campagne') : '' })
  return {
    tuiles,
    zones,
    partDe: zones.some((z) => z.part !== null) ? (wilayas?.de ?? '') : '',
    regles,
    public: lignes.length ? { titre: QUI_A[resultats] ?? `Part des ${resultats}`, lignes } : null,
  }
}
