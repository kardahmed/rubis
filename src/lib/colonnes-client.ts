import { partiesObjectif, trouverObjectif, type Objectif } from './ads'
import { COLONNES, PREREGLAGES } from './colonnes'
import type { BudgetClient, CampagneClient } from './espace-client'
import { da, nombre } from './format'
import { decimal } from './meta-libelles'

// L'espace d'un client, section « Campagnes » (maquettes validées le 17/12/2026) : les indicateurs qu'un client peut voir,
// ceux que je lui autorise, les colonnes qu'il choisit dedans, la recherche et les filtres, chaque case et la ligne de total.
// Ce fichier ne lit rien : il sert au serveur comme au navigateur. Tout est en dinars, au prix convenu : jamais de dollars.

export type FamilleClient = 'resultats' | 'diffusion' | 'clics' | 'video' | 'interactions'
export const FAMILLES_CLIENT: [FamilleClient, string][] = [
  ['resultats', 'Résultats et budget'],
  ['diffusion', 'Diffusion'],
  ['clics', 'Clics'],
  ['video', 'Vidéo'],
  ['interactions', 'Interactions'],
]

// Ce que la base rend d'une campagne suivie sur Meta : des nombres qui s'additionnent d'une campagne à l'autre, sauf la couverture.
export const MESURES = ['impressions', 'couverture', 'clics', 'clics_lien', 'vues_3s', 'thruplays', 'p25', 'p50', 'p75', 'p95', 'p100', 'reactions', 'commentaires', 'partages', 'enregistrements', 'conversations', 'appels', 'appels_20s', 'appels_60s'] as const
export type Mesure = (typeof MESURES)[number]
export type Mesures = Partial<Record<Mesure, number>>
const EST_MESURE = new Set<string>(MESURES)

// « mesures » : ce dont l'indicateur a besoin. La base ne rend une mesure que si un indicateur autorisé en a besoin
// (fonction espace_ads_de, migration 20261217130000) : ce que je décoche pour un client ne sort pas de la base.
export type IndicateurClient = { cle: string; nom: string; famille: FamilleClient; droite: boolean; mesures: Mesure[]; titres?: [Mesure, string][] }
const DE_RUBIS = new Map(COLONNES.map((c) => [c.cle, c]))
// Un indicateur qui existe aussi dans mon Media buying : le même nom, mot pour mot.
const repris = (cle: string, famille: FamilleClient, mesures: Mesure[] = []): IndicateurClient => {
  const c = DE_RUBIS.get(cle)
  return { cle, nom: c?.nom ?? cle, famille, droite: c?.droite ?? true, mesures, ...(c?.titres ? { titres: c.titres as [Mesure, string][] } : {}) }
}
export const INDICATEURS_CLIENT: IndicateurClient[] = [
  repris('resultats', 'resultats'),
  repris('cout_resultat', 'resultats'),
  repris('objectif_calcule', 'resultats'),
  repris('ecart', 'resultats'),
  { cle: 'consomme', nom: 'Budget consommé', famille: 'resultats', droite: true, mesures: [] },
  { cle: 'etat', nom: 'État', famille: 'diffusion', droite: false, mesures: [] },
  { cle: 'debut', nom: 'Date de début', famille: 'diffusion', droite: false, mesures: [] },
  { cle: 'fin', nom: 'Date de fin', famille: 'diffusion', droite: false, mesures: [] },
  repris('impressions', 'diffusion', ['impressions']),
  repris('cpm', 'diffusion', ['impressions']),
  repris('couverture', 'diffusion', ['couverture']),
  repris('repetition', 'diffusion', ['impressions', 'couverture']),
  repris('ctr', 'clics', ['clics', 'impressions']),
  repris('clics_lien', 'clics', ['clics_lien']),
  repris('clics', 'clics', ['clics']),
  repris('ctr_lien', 'clics', ['clics_lien', 'impressions']),
  repris('cpc_lien', 'clics', ['clics_lien']),
  repris('vues_3s', 'video', ['vues_3s']),
  repris('thruplays', 'video', ['thruplays']),
  repris('cout_thruplay', 'video', ['thruplays']),
  repris('video_pct', 'video', ['p25', 'p50', 'p75', 'p95', 'p100']),
  repris('accroche', 'video', ['vues_3s', 'impressions']),
  repris('tenue', 'video', ['thruplays', 'vues_3s']),
  repris('reactions', 'interactions', ['reactions']),
  repris('commentaires', 'interactions', ['commentaires']),
  repris('partages', 'interactions', ['partages']),
  repris('enregistrements', 'interactions', ['enregistrements']),
  repris('conversations', 'interactions', ['conversations']),
  repris('appels', 'interactions', ['appels']),
  repris('appels_20s', 'interactions', ['appels_20s']),
  repris('appels_60s', 'interactions', ['appels_60s']),
  repris('cout_appel_60s', 'interactions', ['appels_60s']),
]
const PAR_CLE = new Map(INDICATEURS_CLIENT.map((i) => [i.cle, i]))
export const nomIndicateurClient = (cle: string) => PAR_CLE.get(cle)?.nom ?? cle
export const estIndicateurClient = (cle: unknown): cle is string => typeof cle === 'string' && PAR_CLE.has(cle)

// Les indicateurs que j'ai décochés pour un client : des clés connues, sans doublon. Vide : il a droit à tout.
export function lireCaches(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  return [...new Set(v.filter(estIndicateurClient))]
}
export const indicateursAutorises = (caches: string[]) => INDICATEURS_CLIENT.filter((i) => !caches.includes(i.cle))

// ---------- Les colonnes affichées ----------

// Les préréglages de mon Media buying, avec les mots de l'espace client : « Diffusion » devient « État », le dépensé en
// dollars devient « Budget consommé », le budget en dollars n'existe pas chez un client.
const CHEZ_LE_CLIENT: Record<string, string | null> = { diffusion: 'etat', depense: 'consomme', budget: null }
export const PREREGLAGES_CLIENT = PREREGLAGES.map((p) => ({
  cle: p.cle,
  nom: p.nom,
  colonnes: p.colonnes.flatMap((c) => {
    const cle = c in CHEZ_LE_CLIENT ? CHEZ_LE_CLIENT[c] : c
    return cle && PAR_CLE.has(cle) ? [cle] : []
  }),
}))

// Le préréglage de l'objectif : celui qui va au plus grand nombre de campagnes. À égalité, « Performance ».
const PREREGLAGE_DE: Record<string, string> = {
  Appels: 'appels',
  'Vues ThruPlay': 'video',
  'Vues de 2 s': 'video',
  'Vues de vidéo': 'video',
  'Clics sur un lien': 'performance_clics',
  'Vues de la page de destination': 'performance_clics',
  'Visites du profil': 'performance_clics',
  Trafic: 'performance_clics',
  'Conversations WhatsApp': 'interactions',
  'Conversations Messenger': 'interactions',
  'Conversations Instagram': 'interactions',
  'Interactions avec la publication': 'interactions',
  'Interactions par message': 'interactions',
  'Ventes par message': 'interactions',
  'Appels WhatsApp': 'interactions',
}
export function prereglageDesObjectifs(objectifs: string[]): string {
  const voix = new Map<string, number>()
  for (const o of objectifs) {
    const p = PREREGLAGE_DE[partiesObjectif(o).performance || o] ?? 'performance'
    voix.set(p, (voix.get(p) ?? 0) + 1)
  }
  let choisi = 'performance'
  let max = voix.get('performance') ?? 0
  for (const [p, n] of voix) {
    if (n > max) {
      choisi = p
      max = n
    }
  }
  return choisi
}

// Ce que le client a choisi : rien (le préréglage de l'objectif), un préréglage, ou ses colonnes à lui (« libre »).
export type ChoixColonnes = { prereglage: string; colonnes: string[] }
export const lireChoix = (v: unknown): ChoixColonnes => {
  const x = (v ?? {}) as { prereglage?: unknown; colonnes?: unknown }
  return { prereglage: typeof x.prereglage === 'string' ? x.prereglage : '', colonnes: Array.isArray(x.colonnes) ? x.colonnes.filter((c): c is string => typeof c === 'string').slice(0, 40) : [] }
}
// Les colonnes du tableau, dans l'ordre : celles qu'il a choisies, moins celles que je ne lui montre pas.
export function colonnesDuClient(choix: ChoixColonnes, caches: string[], objectifs: string[]): { prereglage: string; nom: string; cles: string[] } {
  const permis = (cles: string[]) => [...new Set(cles)].filter((c) => PAR_CLE.has(c) && !caches.includes(c))
  if (choix.prereglage === 'libre') {
    const cles = permis(choix.colonnes)
    if (cles.length > 0) return { prereglage: 'libre', nom: 'Personnalisé', cles }
  }
  const voulu = PREREGLAGES_CLIENT.find((p) => p.cle === choix.prereglage) ?? PREREGLAGES_CLIENT.find((p) => p.cle === prereglageDesObjectifs(objectifs)) ?? PREREGLAGES_CLIENT[0]
  return { prereglage: voulu.cle, nom: voulu.nom, cles: permis(voulu.colonnes) }
}

// Une colonne du tableau, une fois « Vidéo vue à… » dépliée en ses cinq colonnes.
export type ColonneClient = { cle: string; nom: string; droite: boolean }
export const colonnesTableauClient = (cles: string[]): ColonneClient[] =>
  cles.flatMap((cle): ColonneClient[] => {
    const i = PAR_CLE.get(cle)
    if (!i) return []
    return i.titres ? i.titres.map(([k, nom]) => ({ cle: k, nom, droite: true })) : [{ cle, nom: i.nom, droite: i.droite }]
  })

// ---------- La recherche et les filtres ----------

export type FiltresCampagnes = { q: string; budget: string; plateforme: string; type: string; etat: string }
export const ETATS_CAMPAGNE_CLIENT: [CampagneClient['etat'], string][] = [
  ['encours', 'En cours'],
  ['pause', 'En pause'],
  ['terminee', 'Terminée'],
  ['alancer', 'En préparation'],
]
// Un budget dans le filtre : sa facture ou son bon de commande, et le devis d'où il vient.
// (Le nom du budget s'écrit ici comme dans « nomBudgetClient » : ce fichier sert aussi au navigateur, il n'importe rien du serveur.)
export const libelleBudgetClient = (b: Pick<BudgetClient, 'genre' | 'numero' | 'facture_numero' | 'devis_numero'>) =>
  `${b.genre === 'bc' ? (b.numero ?? 'Bon de commande') : (b.facture_numero ?? 'Budget payé')}${b.devis_numero ? ` · devis ${b.devis_numero}` : ''}`

// Sans accent, sans majuscule, sans espace : « fac 2026-006 » trouve « FAC2026-006 » dans un nom de campagne.
const serre = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '')
export function filtrerCampagnes(campagnes: CampagneClient[], budgets: BudgetClient[], f: FiltresCampagnes): CampagneClient[] {
  const parId = new Map(budgets.map((b) => [b.id, b]))
  const cherche = serre(f.q)
  return campagnes.filter((c) => {
    if (f.budget && c.budget_id !== f.budget) return false
    if (f.plateforme && c.plateforme !== f.plateforme) return false
    if (f.type && c.objectif !== f.type) return false
    if (f.etat && c.etat !== f.etat) return false
    if (!cherche) return true
    const b = parId.get(c.budget_id)
    return serre([c.nom, b?.numero, b?.facture_numero, b?.devis_numero].filter(Boolean).join(' ')).includes(cherche)
  })
}

// ---------- Une campagne, en chiffres ----------

// Une campagne entrée à la main (TikTok…) n'a que son résultat et son dépensé : le résultat remplit la colonne du même nom.
const MESURE_DU_RESULTAT: Record<string, Mesure> = { impressions: 'impressions', 'personnes touchées': 'couverture', clics: 'clics_lien', 'vues ThruPlay': 'thruplays', appels: 'appels', conversations: 'conversations' }

// « cout » : ce que la campagne a coûté au client, tout compris (son budget consommé et la commission de son budget), en dinars.
export type LigneCampagne = { c: CampagneClient; lancee: boolean; objectif: Objectif | undefined; resultats: string; cout: number; m: Mesures }
export function ligneCampagne(c: CampagneClient, budgets: BudgetClient[]): LigneCampagne {
  const objectif = trouverObjectif(c.objectif)
  const lancee = c.etat !== 'alancer'
  const commission = budgets.find((b) => b.id === c.budget_id)?.commission_pct ?? 0
  const m: Mesures = {}
  if (c.mesures) {
    for (const [k, v] of Object.entries(c.mesures)) {
      const n = Number(v)
      if (EST_MESURE.has(k) && v !== null && Number.isFinite(n)) m[k as Mesure] = n
    }
  } else if (lancee) {
    const k = MESURE_DU_RESULTAT[objectif?.resultats ?? '']
    if (k) m[k] = c.resultat
  }
  return { c, lancee, objectif, resultats: objectif?.resultats ?? 'résultats', cout: lancee ? (c.consomme_da * (100 + commission)) / 100 : 0, m }
}

const TAUX: Record<string, [Mesure, Mesure]> = { ctr: ['clics', 'impressions'], ctr_lien: ['clics_lien', 'impressions'], accroche: ['vues_3s', 'impressions'], tenue: ['thruplays', 'vues_3s'] }
const COUTS: Record<string, Mesure> = { cpc_lien: 'clics_lien', cout_thruplay: 'thruplays', cout_appel_60s: 'appels_60s' }

// Le nombre derrière une case. Vide : la case s'écrit « — » (pas lancée, pas suivie sur Meta, ou rien à diviser).
export function valeurCase(l: LigneCampagne, cle: string): number | null {
  if (EST_MESURE.has(cle)) return l.m[cle as Mesure] || null
  if (cle === 'resultats') return l.lancee ? l.c.resultat : null
  if (cle === 'objectif_calcule') return l.c.objectif_calcule > 0 ? l.c.objectif_calcule : null
  if (cle === 'consomme') return l.lancee ? l.c.consomme_da : null
  if (cle === 'cout_resultat') return l.c.resultat > 0 && l.cout > 0 ? (l.cout / l.c.resultat) * (l.objectif?.cpm ? 1000 : 1) : null
  if (cle === 'cpm') return l.m.impressions && l.cout > 0 ? (l.cout / l.m.impressions) * 1000 : null
  if (cle === 'repetition') return l.m.couverture && l.m.impressions ? l.m.impressions / l.m.couverture : null
  const taux = TAUX[cle]
  if (taux) {
    const [haut, bas] = [l.m[taux[0]], l.m[taux[1]]]
    return haut !== undefined && bas ? haut / bas : null
  }
  const par = COUTS[cle]
  if (par) return l.m[par] && l.cout > 0 ? l.cout / (l.m[par] as number) : null
  return null
}

// Un montant en dinars. Sous 10 DA (un coût par vue, par clic), les centimes comptent : « 4,04 DA ».
export const daPrecis = (n: number) => (Math.abs(n) >= 10 ? da(n) : `${decimal(n)}\u00a0DA`)
const ARGENT = new Set(['cout_resultat', 'cpm', 'cpc_lien', 'cout_thruplay', 'cout_appel_60s'])
// Un nombre écrit comme sa colonne le veut : un montant, un pourcentage, une répétition ou un compte.
export function direCase(cle: string, v: number): string {
  if (cle === 'consomme') return da(v)
  if (ARGENT.has(cle)) return daPrecis(v)
  if (cle in TAUX) return `${decimal(v * 100)}\u00a0%`
  if (cle === 'repetition') return decimal(v)
  return nombre(v)
}
// Sous un coût par résultat : « par appel », ou « les 1 000 impressions » quand l'objectif se paie au mille.
export const parResultat = (o: Objectif | undefined) => (o?.cpm ? `les 1\u00a0000 ${o.resultats.split(' ')[0]}` : `par ${o?.par || 'résultat'}`)

// ---------- La ligne de total ----------

const campagnes = (n: number) => `${n} campagne${n > 1 ? 's' : ''}`
// « vide » : la colonne n'a pas de total (un état, une date). « tiret » : rien à additionner (un objectif, une couverture).
export type CaseTotal = { genre: 'vide' } | { genre: 'tiret' } | { genre: 'chiffres'; fort?: boolean; lignes: { haut: string; bas?: string }[] }
const TIRET: CaseTotal = { genre: 'tiret' }
const SANS_TOTAL = new Set(['etat', 'debut', 'fin'])
// Jamais additionnées : une même personne peut voir plusieurs campagnes, et un objectif ne s'ajoute pas à un autre.
const JAMAIS = new Set(['couverture', 'repetition', 'objectif_calcule', 'ecart'])

export function caseTotal(cle: string, lignes: LigneCampagne[]): CaseTotal {
  if (SANS_TOTAL.has(cle)) return { genre: 'vide' }
  if (JAMAIS.has(cle)) return TIRET
  const somme = (liste: LigneCampagne[], lire: (l: LigneCampagne) => number) => liste.reduce((s, l) => s + lire(l), 0)
  const sur = (n: number) => (n === lignes.length ? undefined : campagnes(n))
  if (cle === 'consomme') {
    const lancees = lignes.filter((l) => l.lancee)
    return lancees.length ? { genre: 'chiffres', fort: true, lignes: [{ haut: da(somme(lancees, (l) => l.c.consomme_da)) }] } : TIRET
  }
  if (cle === 'resultats' || cle === 'cout_resultat') {
    // Par genre de résultat. Des impressions ou une couverture se lisent dans leur colonne, pas ici.
    const genres = new Map<string, LigneCampagne[]>()
    for (const l of lignes) {
      if (!l.lancee || l.objectif?.cpm) continue
      genres.set(l.resultats, [...(genres.get(l.resultats) ?? []), l])
    }
    const sorties = [...genres].flatMap(([genre, liste]) => {
      const total = somme(liste, (l) => l.c.resultat)
      if (cle === 'resultats') return [{ haut: nombre(total), bas: sur(liste.length) ? `${genre}, ${sur(liste.length)}` : genre }]
      const cout = somme(liste, (l) => l.cout)
      return total > 0 && cout > 0 ? [{ haut: daPrecis(cout / total), bas: parResultat(liste[0].objectif) }] : []
    })
    return sorties.length ? { genre: 'chiffres', lignes: sorties } : TIRET
  }
  if (EST_MESURE.has(cle)) {
    const avec = lignes.filter((l) => l.m[cle as Mesure])
    return avec.length ? { genre: 'chiffres', lignes: [{ haut: nombre(somme(avec, (l) => l.m[cle as Mesure] as number)), bas: sur(avec.length) }] } : TIRET
  }
  // Un taux ou un coût se recalcule sur les totaux des campagnes qui ont de quoi le calculer.
  const [haut, bas]: [(l: LigneCampagne) => number | undefined, (l: LigneCampagne) => number | undefined] =
    cle === 'cpm'
      ? [(l) => l.cout * 1000, (l) => l.m.impressions]
      : cle in TAUX
        ? [(l) => l.m[TAUX[cle][0]], (l) => l.m[TAUX[cle][1]]]
        : cle in COUTS
          ? [(l) => l.cout, (l) => l.m[COUTS[cle]]]
          : [() => undefined, () => undefined]
  const avec = lignes.filter((l) => haut(l) !== undefined && bas(l))
  const dessus = somme(avec, (l) => haut(l) as number)
  const dessous = somme(avec, (l) => bas(l) as number)
  if (!(dessous > 0) || (!(cle in TAUX) && !(dessus > 0))) return TIRET
  return { genre: 'chiffres', lignes: [{ haut: direCase(cle, dessus / dessous) }] }
}
