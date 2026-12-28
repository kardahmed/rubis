import { composerAudience, lireCarteLue, type AudienceRapport, type CarteLue } from './carte'
import { estIdentifiant } from './donnees'
import { lireResultatsReels } from './donnees-resultats'
import type { MesAds } from './espace-client'
import { da, nombre } from './format'
import type { Periode } from './periodes'
import { direPeriode } from './rapport'
import { composer, formatDe, type QuiRepondLu } from './qui-repond'
import { moisCourt, nomMois, retourDa, type ResultatsReels } from './resultats-reels'
import { createClient } from './supabase/server'

// Les pages en plus du rapport (propositions validées par Ahmad le 27/12/2026) : « Vos résultats » (ce que le client a saisi,
// mois par mois), « Votre audience » (la carte de sa page Ads, en tableaux) et « Vos créatifs » (ses pubs classées par leur
// résultat). Pour les budgets du rapport et sa période. La base vérifie qui lit : moi, le client et son groupe, son agence.
// Que des nombres de résultats et le budget consommé au prix convenu : aucun dollar, aucun coût d'achat, aucun compte pub.

export type TuilePage = { valeur: string; label: string; note: string }
export type LigneResultats = { mois: string; rdv: number | null; ventes: number | null; ca: number | null; coutVente: number | null; retour: number | null }
export type PageResultats = { tuiles: TuilePage[]; lignes: LigneResultats[]; total: LigneResultats }
export type LigneCreatif = { rang: number; nom: string; format: string; n: number; part: number; barre: number }
export type PageCreatifs = { resultats: string; tuiles: TuilePage[]; lignes: LigneCreatif[]; autres: { pubs: number; n: number; part: number } | null; pubs: number; total: number }
export type PagesRapport = { resultats: PageResultats | null; audience: AudienceRapport | null; creatifs: PageCreatifs | null }

// Au-delà, les plus anciens budgets ne comptent pas dans ces pages (un rapport « depuis le début » d'un gros client).
const MAX_BUDGETS = 24

const paires = <T extends string | number>(l: unknown): [T, number][] => (Array.isArray(l) ? l.flatMap((x) => (Array.isArray(x) ? [[x[0] as T, Number(x[1]) || 0] as [T, number]] : [])) : [])

// Ce que rend rapport_audience (migration 20261228010000), comme « Qui répond le mieux ». Null tant que la base ne l'a pas.
async function lireAudience(budgets: string[], periode: Periode): Promise<QuiRepondLu | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('rapport_audience', { p_budgets: budgets, p_du: periode.depuis, p_au: periode.jusqua })
  if (error) {
    if (!/rapport_audience|PGRST202|42883/.test(`${error.code} ${error.message}`)) console.warn(`[rapport] audience : ${error.message}`)
    return null
  }
  if (!data) return null
  const lu = data as Record<string, unknown>
  const classement = Array.isArray(lu.classement) ? (lu.classement as Record<string, unknown>[]) : []
  return {
    resultat_type: String(lu.resultat_type ?? ''),
    genres: Number(lu.genres) || 0,
    total: Number(lu.total) || 0,
    campagnes: Number(lu.campagnes) || 0,
    age_genre: paires<string>(lu.age_genre),
    regions: paires<string>(lu.regions),
    regions_clics: paires<string>(lu.regions_clics),
    heures: paires<number>(lu.heures),
    pubs: Number(lu.pubs) || 0,
    pubs_total: Number(lu.pubs_total) || 0,
    meilleur: null,
    classement: classement.map((p) => ({
      nom: String(p.nom ?? ''),
      genre: String(p.genre ?? ''),
      largeur: p.largeur === null || p.largeur === undefined ? null : Number(p.largeur),
      hauteur: p.hauteur === null || p.hauteur === undefined ? null : Number(p.hauteur),
      resultats: Number(p.resultats) || 0,
      du: typeof p.du === 'string' ? p.du.slice(0, 10) : null,
      au: typeof p.au === 'string' ? p.au.slice(0, 10) : null,
    })),
  }
}

// Le ciblage des budgets (carte_ciblage, budget par budget), réduit aux campagnes du rapport.
async function lireCiblage(budgets: string[], campagnes: Set<string>): Promise<CarteLue | null> {
  const supabase = await createClient()
  const lues = await Promise.all(budgets.map(async (id) => {
    const { data, error } = await supabase.rpc('carte_ciblage', { p_budget: id })
    return error || !data ? null : lireCarteLue(data)
  }))
  const toutes = lues.filter((l): l is CarteLue => l !== null)
  if (toutes.length === 0) return null
  const emplacements = new Map<string, number>()
  for (const l of toutes) for (const [cle, n] of l.emplacements) emplacements.set(cle, (emplacements.get(cle) ?? 0) + n)
  return { campagnes: toutes.flatMap((l) => l.campagnes).filter((c) => campagnes.has(c.id)), emplacements: [...emplacements.entries()] }
}

export async function lirePagesRapport(ads: MesAds, periode: Periode, pour: 'client' | 'agence'): Promise<PagesRapport> {
  const budgets = [...new Set(ads.budgets.map((b) => b.id))].filter(estIdentifiant).slice(0, MAX_BUDGETS)
  if (budgets.length === 0) return { resultats: null, audience: null, creatifs: null }
  const [qui, ciblage, reels] = await Promise.all([
    lireAudience(budgets, periode),
    lireCiblage(budgets, new Set(ads.campagnes.map((c) => c.id))),
    Promise.all(budgets.map((id) => lireResultatsReels(id))),
  ])
  return { resultats: composerResultats(reels, periode, pour), audience: composerAudience(ciblage, qui, ads), creatifs: composerCreatifs(qui) }
}

// ---------- Vos résultats ----------

const finDuMois = (mois: string) => new Date(Date.UTC(Number(mois.slice(0, 4)), Number(mois.slice(5, 7)), 0)).toISOString().slice(0, 10)
const plus = (a: number | null, b: number | null) => (b === null ? a : (a ?? 0) + b)

function ligne(mois: string, x: { consomme: number; rdv: number | null; ventes: number | null; ca: number | null }): LigneResultats {
  return {
    mois,
    rdv: x.rdv,
    ventes: x.ventes,
    ca: x.ca,
    coutVente: x.ventes && x.consomme > 0 ? Math.round(x.consomme / x.ventes) : null,
    retour: x.ca && x.consomme > 0 ? x.ca / x.consomme : null,
  }
}

export function composerResultats(lus: (ResultatsReels | null)[], periode: Periode, pour: 'client' | 'agence'): PageResultats | null {
  // Seuls les mois saisis comptent ; deux budgets du même mois s'additionnent.
  const parMois = new Map<string, { consomme: number; rdv: number | null; ventes: number | null; ca: number | null; parLui: boolean }>()
  for (const r of lus)
    for (const m of r?.mois ?? []) {
      if (m.saisi_le === null || m.mois > periode.jusqua || (periode.depuis && finDuMois(m.mois) < periode.depuis)) continue
      const x = parMois.get(m.mois) ?? { consomme: 0, rdv: null, ventes: null, ca: null, parLui: true }
      x.consomme += m.consomme
      x.rdv = plus(x.rdv, m.rendez_vous)
      x.ventes = plus(x.ventes, m.ventes)
      x.ca = plus(x.ca, m.chiffre_affaires)
      x.parLui = x.parLui && m.saisi_par === 'client'
      parMois.set(m.mois, x)
    }
  if (parMois.size === 0) return null
  const mois = [...parMois.entries()].sort(([a], [b]) => a.localeCompare(b))
  const somme = mois.reduce((s, [, x]) => ({ consomme: s.consomme + x.consomme, rdv: plus(s.rdv, x.rdv), ventes: plus(s.ventes, x.ventes), ca: plus(s.ca, x.ca) }), { consomme: 0, rdv: null as number | null, ventes: null as number | null, ca: null as number | null })
  const total = ligne('Total', somme)
  if (!somme.rdv && !somme.ventes && !somme.ca) return null
  // « juillet et août », « de juillet à décembre » ; l'année quand elle change.
  const annees = new Set(mois.map(([m]) => m.slice(0, 4))).size > 1
  const court = (m: string) => (annees ? `${moisCourt(m)} ${m.slice(0, 4)}` : moisCourt(m))
  const noms = mois.map(([m]) => court(m))
  const quand = noms.length <= 3 ? (noms.length === 1 ? noms[0] : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`) : `de ${noms[0]} à ${noms[noms.length - 1]}`
  const parLui = pour === 'client' && mois.every(([, x]) => x.parLui)
  const note = parLui ? `Saisis par vous, ${quand}` : quand.charAt(0).toUpperCase() + quand.slice(1)
  const tuiles: TuilePage[] = []
  if (somme.ventes) tuiles.push({ valeur: nombre(somme.ventes), label: somme.ventes > 1 ? 'Ventes' : 'Vente', note: note.replace('Saisis', 'Saisies') })
  else if (somme.rdv) tuiles.push({ valeur: nombre(somme.rdv), label: 'Rendez-vous', note })
  if (somme.ca) {
    tuiles.push({ valeur: da(somme.ca), label: 'Chiffre d’affaires', note: `Pour ${da(somme.consomme)} de pub` })
    if (total.retour !== null) tuiles.push({ valeur: retourDa(total.retour), label: 'Retour pour 1 DA de pub', note: total.coutVente !== null ? `Coût par vente : ${da(total.coutVente)}` : '' })
  } else if (total.coutVente !== null) tuiles.push({ valeur: da(total.coutVente), label: 'Coût par vente', note: `Pour ${da(somme.consomme)} de pub` })
  return { tuiles, lignes: mois.map(([m, x]) => ligne(nomMois(m), x)), total }
}

// ---------- Vos créatifs ----------

const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
// Un nom de pub qui est une note de l'agence (« ERREUR », « TEST », « COPIE »…), vide ou un simple numéro : comme dans
// l'analyse, la pub se désigne par son format et ses dates, « Image du 15 au 16 juillet 2026 » (proposition faite à Ahmad
// le 28/12/2026). Sans ses dates (base sans la migration 20261228020000), le nom reste tel quel.
const NOTE = /^(?:erreur|error|test|tests|essai|copie|copy|brouillon|draft|nouvelle pub|nouvelle publicit[ée]|new ad|sans titre|untitled|pub|publicit[ée])[\s\d#()._-]*$/i
type PubClassee = NonNullable<QuiRepondLu['classement']>[number]
export function nomDePub(p: PubClassee): string {
  const nom = p.nom.trim()
  if (nom && !NOTE.test(nom) && !/^[\d\s#._-]+$/.test(nom)) return nom
  if (!p.du || !p.au) return nom || 'Publicité sans nom'
  const quand = direPeriode({ cle: 'dates', label: '', depuis: p.du, jusqua: p.au }, p.au).replace(/^le /, 'du ')
  return `${formatDe(p.genre, p.largeur, p.hauteur)} ${quand}`
}
// « Vidéo verticale » → « vidéos verticales » : chaque mot au pluriel.
const auPluriel = (format: string, n: number) => (n > 1 ? format.toLowerCase().split(' ').map((m) => `${m}s`).join(' ') : format.toLowerCase())

export function composerCreatifs(lu: QuiRepondLu | null): PageCreatifs | null {
  const liste = lu?.classement ?? []
  const q = lu ? composer(lu) : null
  // Un classement : au moins deux pubs qui ont amené le résultat.
  if (!lu || !q || lu.pubs < 2 || liste.length < 2 || lu.pubs_total <= 0) return null
  const resultats = q.resultats
  const total = lu.pubs_total
  const part = (n: number) => (n > 0 ? Math.max(1, Math.round((n * 100) / total)) : 0)
  const lignes: LigneCreatif[] = liste.map((p, i) => ({
    rang: i + 1,
    nom: nomDePub(p),
    format: formatDe(p.genre, p.largeur, p.hauteur),
    n: p.resultats,
    part: part(p.resultats),
    barre: liste[0].resultats > 0 ? Math.round((p.resultats * 100) / liste[0].resultats) : 0,
  }))
  // Deux pubs au même nom de format et de dates (deux images « ERREUR » des 15 et 16 juillet) : numérotées, pour les distinguer.
  const fois = new Map<string, number>()
  for (const l of lignes) fois.set(l.nom, (fois.get(l.nom) ?? 0) + 1)
  const vus = new Map<string, number>()
  for (const l of lignes)
    if ((fois.get(l.nom) ?? 0) > 1 && l.nom !== liste[l.rang - 1].nom.trim()) {
      const k = (vus.get(l.nom) ?? 0) + 1
      vus.set(l.nom, k)
      l.nom = `${l.nom} (${k})`
    }
  const listes = lignes.reduce((s, l) => s + l.n, 0)
  const autres = lu.pubs > lignes.length && total > listes ? { pubs: lu.pubs - lignes.length, n: total - listes, part: part(total - listes) } : null
  const formats = new Map<string, number>()
  for (const l of lignes) formats.set(l.format, (formats.get(l.format) ?? 0) + 1)
  const deFormats = [...formats.entries()].sort((a, b) => b[1] - a[1]).map(([f, n]) => `${n} ${auPluriel(f, n)}`).join(', ')
  const tuiles: TuilePage[] = [
    { valeur: nombre(lu.pubs), label: `Créatifs qui ont amené des ${resultats}`, note: autres ? `Les ${lignes.length} premiers : ${deFormats}` : deFormats },
  ]
  if (lu.pubs >= 3) {
    const deux = lignes[0].n + lignes[1].n
    tuiles.push({ valeur: `${Math.round((deux * 100) / total)}\u00a0%`, label: `Des ${resultats} avec les 2 premiers`, note: `${nombre(deux)} ${resultats} sur ${nombre(total)}` })
  }
  tuiles.push({ valeur: nombre(lignes[0].n), label: `${majuscule(resultats)} avec le premier`, note: lignes[0].nom })
  return { resultats, tuiles, lignes, autres, pubs: lu.pubs, total }
}
