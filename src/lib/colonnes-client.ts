import { joursRestants, trouverObjectif, type Objectif } from './ads'
import { partDe } from './budgets'
import { dateFr } from './calculs'
import { COLONNES, PREREGLAGES, deplier } from './colonnes'
import type { BudgetClient, CampagneClient } from './espace-client'
import { da, nombre } from './format'
import { decimal } from './meta-libelles'

// L'espace d'un client, section « Campagnes » (maquettes validées le 17/12/2026) : les indicateurs qu'un client peut voir,
// ceux que je lui autorise, les colonnes qu'il choisit dedans, la recherche et les filtres, chaque case et la ligne de total.
// Ce fichier ne lit rien : il sert au serveur comme au navigateur. Tout est en dinars, au prix convenu : jamais de dollars.
// Le coût par résultat d'une campagne est son prix client quand je l'ai saisi (maquettes validées le 29/12/2026).

export type FamilleClient = 'resultats' | 'diffusion' | 'clics' | 'video' | 'interactions'
export const FAMILLES_CLIENT: [FamilleClient, string][] = [
  ['resultats', 'Résultats et budget'],
  ['diffusion', 'Diffusion'],
  ['clics', 'Clics'],
  ['video', 'Vidéo'],
  ['interactions', 'Interactions'],
]

// Ce que la base rend d'une campagne suivie sur Meta : des nombres qui s'additionnent d'une campagne à l'autre, sauf la couverture.
export const MESURES = ['impressions', 'couverture', 'clics', 'clics_lien', 'lectures', 'vues_3s', 'thruplays', 'p25', 'p50', 'p75', 'p95', 'p100', 'reactions', 'commentaires', 'partages', 'enregistrements', 'conversations', 'appels', 'appels_20s', 'appels_60s', 'interactions_publication', 'jaime_page', 'nouveaux_contacts', 'vues_destination', 'prospects', 'achats', 'inscriptions'] as const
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
  repris('prospects', 'resultats', ['prospects']),
  repris('achats', 'resultats', ['achats']),
  repris('inscriptions', 'resultats', ['inscriptions']),
  { cle: 'etat', nom: 'État', famille: 'diffusion', droite: false, mesures: [] },
  { cle: 'debut', nom: 'Date de début', famille: 'diffusion', droite: false, mesures: [] },
  { cle: 'fin', nom: 'Date de fin', famille: 'diffusion', droite: false, mesures: [] },
  repris('impressions', 'diffusion', ['impressions']),
  repris('cpm', 'diffusion', ['impressions']),
  repris('couverture', 'diffusion', ['couverture']),
  repris('repetition', 'diffusion', ['impressions', 'couverture']),
  repris('cout_1000_personnes', 'diffusion', ['couverture']),
  repris('ctr', 'clics', ['clics', 'impressions']),
  repris('clics_lien', 'clics', ['clics_lien']),
  repris('clics', 'clics', ['clics']),
  repris('ctr_lien', 'clics', ['clics_lien', 'impressions']),
  repris('cpc_lien', 'clics', ['clics_lien']),
  repris('cpc_tous', 'clics', ['clics']),
  repris('vues_destination', 'clics', ['vues_destination']),
  repris('lectures', 'video', ['lectures']),
  repris('vues_3s', 'video', ['vues_3s']),
  repris('cout_vue_3s', 'video', ['vues_3s']),
  repris('thruplays', 'video', ['thruplays']),
  repris('cout_thruplay', 'video', ['thruplays']),
  // Une colonne par seuil, comme chez Meta et TikTok (21/12/2026) : je peux en cacher une sans cacher les autres.
  repris('p25', 'video', ['p25']),
  repris('p50', 'video', ['p50']),
  repris('p75', 'video', ['p75']),
  repris('p95', 'video', ['p95']),
  repris('p100', 'video', ['p100']),
  repris('accroche', 'video', ['vues_3s', 'impressions']),
  repris('tenue', 'video', ['thruplays', 'vues_3s']),
  repris('interactions_publication', 'interactions', ['interactions_publication']),
  repris('reactions', 'interactions', ['reactions']),
  repris('commentaires', 'interactions', ['commentaires']),
  repris('partages', 'interactions', ['partages']),
  repris('enregistrements', 'interactions', ['enregistrements']),
  repris('jaime_page', 'interactions', ['jaime_page']),
  repris('conversations', 'interactions', ['conversations']),
  repris('cout_conversation', 'interactions', ['conversations']),
  repris('nouveaux_contacts', 'interactions', ['nouveaux_contacts']),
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
  return [...new Set(deplier(v).filter(estIndicateurClient))]
}
export const indicateursAutorises = (caches: string[]) => {
  const cachees = deplier(caches)
  return INDICATEURS_CLIENT.filter((i) => !cachees.includes(i.cle))
}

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

// Les colonnes de départ, tant que le client n'a rien choisi : celles du tableau validé le 17/12/2026. Les mêmes pour toutes
// les campagnes, quel que soit leur objectif (Ahmad, 17/12/2026 : pas de choix « par objectif ») : les ThruPlays se lisent sur
// chaque campagne, de notoriété, d'appels ou de vente, et leur total les compte toutes.
export const COLONNES_CLIENT_DEPART = ['etat', 'resultats', 'objectif_calcule', 'ecart', 'cout_resultat', 'consomme', 'impressions', 'couverture', 'thruplays']

// Ce que le client a choisi : rien (les colonnes de départ), un préréglage, ou ses colonnes à lui (« libre »).
export type ChoixColonnes = { prereglage: string; colonnes: string[] }
export const lireChoix = (v: unknown): ChoixColonnes => {
  const x = (v ?? {}) as { prereglage?: unknown; colonnes?: unknown }
  return { prereglage: typeof x.prereglage === 'string' ? x.prereglage : '', colonnes: Array.isArray(x.colonnes) ? deplier(x.colonnes).filter((c): c is string => typeof c === 'string').slice(0, 40) : [] }
}
// Les colonnes du tableau, dans l'ordre : celles qu'il a choisies, moins celles que je ne lui montre pas.
export function colonnesDuClient(choix: ChoixColonnes, caches: string[]): { prereglage: string; nom: string; cles: string[] } {
  const cachees = deplier(caches)
  const permis = (cles: string[]) => [...new Set(deplier(cles) as string[])].filter((c) => PAR_CLE.has(c) && !cachees.includes(c))
  const voulu = PREREGLAGES_CLIENT.find((p) => p.cle === choix.prereglage)
  if (voulu) return { prereglage: voulu.cle, nom: voulu.nom, cles: permis(voulu.colonnes) }
  // Ses colonnes à lui ; sinon, ou si je les ai toutes cachées depuis, celles de départ ; à défaut, tout ce qu'il a le droit de voir.
  const siennes = choix.prereglage === 'libre' ? permis(choix.colonnes) : []
  const depart = permis(COLONNES_CLIENT_DEPART)
  const cles = siennes.length > 0 ? siennes : depart.length > 0 ? depart : indicateursAutorises(caches).map((i) => i.cle)
  return { prereglage: 'libre', nom: 'Personnalisé', cles }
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
  }
  // Le résultat remplit la colonne du même nom quand la plateforme ne l'a pas rendue : une campagne entrée à la main, ou
  // reliée à TikTok pour une mesure que TikTok ne donne pas comme Meta (ses vues ThruPlay sont ses vues de 6 s).
  if (lancee && (!c.mesures || c.plateforme === 'TikTok')) {
    const k = MESURE_DU_RESULTAT[objectif?.resultats ?? '']
    if (k && m[k] === undefined) m[k] = c.resultat
  }
  return { c, lancee, objectif, resultats: objectif?.resultats ?? 'résultats', cout: lancee ? (c.consomme_da * (100 + commission)) / 100 : 0, m }
}

const TAUX: Record<string, [Mesure, Mesure]> = { ctr: ['clics', 'impressions'], ctr_lien: ['clics_lien', 'impressions'], accroche: ['vues_3s', 'impressions'], tenue: ['thruplays', 'vues_3s'] }
const COUTS: Record<string, Mesure> = { cpc_lien: 'clics_lien', cpc_tous: 'clics', cout_vue_3s: 'vues_3s', cout_thruplay: 'thruplays', cout_conversation: 'conversations', cout_appel_60s: 'appels_60s' }

// Le prix client (maquettes validées par Ahmad le 29/12/2026) : sur une campagne où je l'ai saisi, le client voit ce prix comme
// coût par résultat, et comme coût de la colonne qui compte le même résultat (le coût par ThruPlay d'une campagne de vues…).
// Les autres campagnes gardent leur coût réel.
export const prixPrevu = (l: LigneCampagne): number | null => {
  const p = Number(l.c.prix_client)
  return l.c.prix_client != null && Number.isFinite(p) && p > 0 ? p : null
}
// Le prix de plusieurs campagnes, pondéré par leurs objectifs : seulement si chacune a son prix et son objectif.
export function prixMoyen(lignes: LigneCampagne[]): number | null {
  if (lignes.length === 0 || lignes.some((l) => prixPrevu(l) === null || l.c.objectif_calcule <= 0)) return null
  const objectif = lignes.reduce((s, l) => s + l.c.objectif_calcule, 0)
  return lignes.reduce((s, l) => s + (prixPrevu(l) as number) * l.c.objectif_calcule, 0) / objectif
}
// La mesure que compte chaque colonne de coût ; au prix client quand c'est celle du résultat de la campagne.
const MESURE_DU_COUT: Record<string, Mesure> = { ...COUTS, cpm: 'impressions', cout_1000_personnes: 'couverture' }
const auPrix = (l: LigneCampagne, cle: string) => (MESURE_DU_COUT[cle] && MESURE_DU_COUT[cle] === MESURE_DU_RESULTAT[l.resultats] ? prixPrevu(l) : null)

// Le nombre derrière une case. Vide : la case s'écrit « — » (pas lancée, pas suivie sur Meta, ou rien à diviser).
export function valeurCase(l: LigneCampagne, cle: string): number | null {
  if (EST_MESURE.has(cle)) return l.m[cle as Mesure] || null
  if (cle === 'resultats') return l.lancee ? l.c.resultat : null
  if (cle === 'objectif_calcule') return l.c.objectif_calcule > 0 ? l.c.objectif_calcule : null
  if (cle === 'consomme') return l.lancee && l.c.budget_id ? l.c.consomme_da : null
  if (cle === 'cout_resultat') return prixPrevu(l) ?? (l.c.resultat > 0 && l.cout > 0 ? (l.cout / l.c.resultat) * (l.objectif?.cpm ? 1000 : 1) : null)
  const prix = auPrix(l, cle)
  if (prix !== null) return prix
  if (cle === 'cpm') return l.m.impressions && l.cout > 0 ? (l.cout / l.m.impressions) * 1000 : null
  if (cle === 'repetition') return l.m.couverture && l.m.impressions ? l.m.impressions / l.m.couverture : null
  if (cle === 'cout_1000_personnes') return l.m.couverture && l.cout > 0 ? (l.cout / l.m.couverture) * 1000 : null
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
const ARGENT = new Set(['cout_resultat', 'cpm', 'cout_1000_personnes', 'cpc_lien', 'cpc_tous', 'cout_vue_3s', 'cout_thruplay', 'cout_conversation', 'cout_appel_60s'])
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

// Une case du tableau en texte (le PDF du rapport, 17/12/2026), comme le tableau l'affiche : en gras ce que le tableau
// met en gras, en gris ce qu'il grise. Rien : la case s'écrit « — ».
export type TexteCase = { haut: string; bas?: string; fort?: boolean; sourd?: boolean }
export function texteCase(cle: string, l: LigneCampagne, jour: string): TexteCase | null {
  const c = l.c
  if (cle === 'etat') return { haut: ETATS_CAMPAGNE_CLIENT.find(([e]) => e === c.etat)?.[1] ?? c.etat }
  if (cle === 'debut') return c.debut ? { haut: dateFr(c.debut) } : { haut: 'À fixer', sourd: true }
  if (cle === 'fin') {
    if (!c.fin) return { haut: 'À fixer', sourd: true }
    const restants = joursRestants(c.fin, jour)
    return { haut: dateFr(c.fin), bas: (c.etat === 'encours' || c.etat === 'pause') && restants >= 0 ? `${restants} jour${restants > 1 ? 's restants' : ' restant'}` : undefined }
  }
  if (cle === 'resultats') return l.lancee ? { haut: nombre(c.resultat), bas: l.resultats, fort: true } : null
  if (cle === 'objectif_calcule') return c.objectif_calcule > 0 ? { haut: nombre(c.objectif_calcule), bas: l.resultats, fort: true } : null
  if (cle === 'ecart') {
    if (!l.lancee || c.objectif_calcule <= 0) return null
    const d = c.resultat - c.objectif_calcule
    return { haut: `${d >= 0 ? '+' : '−'}${nombre(Math.abs(d))}`, bas: `${Math.round((c.resultat / c.objectif_calcule) * 100)}\u00a0% de l’objectif`, fort: true }
  }
  if (cle === 'consomme') {
    if (!c.budget_id) return null
    return l.lancee ? { haut: da(c.consomme_da), bas: `${partDe(c.consomme_da, c.budget_da) || '0\u00a0%'} de son budget`, fort: true } : { haut: '—', bas: `sur ${da(c.budget_da)}`, sourd: true }
  }
  const v = valeurCase(l, cle)
  if (v === null) return null
  return cle === 'cout_resultat' ? { haut: direCase(cle, v), bas: parResultat(l.objectif), fort: true } : { haut: direCase(cle, v) }
}

// ---------- La ligne de total ----------
// Comme la ligne du bas du Gestionnaire de publicités de Meta (capture d'Ahmad, 17/12/2026) : ce qui s'additionne fait sa
// somme (« Total ») ; un résultat ne s'additionne qu'à un résultat du même genre, sinon « — » et « Plusieurs conversions » ;
// la couverture est celle de Meta sans doublon (« Comptes Meta »), et la répétition se calcule dessus (« Par compte Meta »).

// « vide » : la colonne n'a pas de total (un état, une date). « tiret » : rien à additionner. « sourd » : en gris, pas en gras.
export type CaseTotal = { genre: 'vide' } | { genre: 'tiret' } | { genre: 'chiffres'; fort?: boolean; sourd?: boolean; lignes: { haut: string; bas?: string }[] }
// La couverture sans doublon des campagnes Meta du tableau, et leurs impressions, lues chez Meta ; de même pour ses
// campagnes reliées à TikTok, lues chez TikTok (maquette « cases TikTok remplies », 22/12/2026).
export type Ensemble = { couverture: number; impressions: number }
export type Ensembles = { meta?: Ensemble | null; tiktok?: Ensemble | null }
const TIRET: CaseTotal = { genre: 'tiret' }
const PLUSIEURS: CaseTotal = { genre: 'chiffres', sourd: true, lignes: [{ haut: '—', bas: 'Plusieurs conversions' }] }
const TOTAL = 'Total'
const SANS_TOTAL = new Set(['etat', 'debut', 'fin'])
const PAR_RESULTAT = new Set(['resultats', 'cout_resultat', 'objectif_calcule', 'ecart'])

export function caseTotal(cle: string, lignes: LigneCampagne[], ensembles?: Ensembles | null): CaseTotal {
  if (SANS_TOTAL.has(cle)) return { genre: 'vide' }
  const somme = (liste: LigneCampagne[], lire: (l: LigneCampagne) => number) => liste.reduce((s, l) => s + lire(l), 0)
  const ensemble = ensembles?.meta
  if (cle === 'couverture') {
    // Une ligne par plateforme : une personne touchée sur Meta et sur TikTok ne se dédoublonne pas d'une plateforme à l'autre.
    const parts: { haut: string; bas: string }[] = []
    if (ensemble && ensemble.couverture > 0) parts.push({ haut: nombre(ensemble.couverture), bas: 'Comptes Meta' })
    if (ensembles?.tiktok && ensembles.tiktok.couverture > 0) parts.push({ haut: nombre(ensembles.tiktok.couverture), bas: 'Comptes TikTok' })
    return parts.length ? { genre: 'chiffres', lignes: parts } : TIRET
  }
  if (cle === 'repetition')
    return ensemble && ensemble.couverture > 0 && ensemble.impressions > 0 ? { genre: 'chiffres', lignes: [{ haut: direCase('repetition', ensemble.impressions / ensemble.couverture), bas: 'Par compte Meta' }] } : TIRET
  if (cle in MESURE_DU_COUT) {
    // Toutes les campagnes qui comptent cette mesure sont au prix client sur ce résultat : leur prix moyen.
    const mesurees = lignes.filter((l) => l.m[MESURE_DU_COUT[cle]])
    const prix = mesurees.length > 0 && mesurees.every((l) => auPrix(l, cle) !== null) ? prixMoyen(mesurees) : null
    if (prix !== null) return { genre: 'chiffres', lignes: [{ haut: direCase(cle, prix) }] }
  }
  if (cle === 'cout_1000_personnes') {
    // Comme chez Meta : ce qu'ont coûté ses campagnes Meta, sur leur couverture sans doublon. Une campagne Meta sans coût connu : « — ».
    const metas = lignes.filter((l) => l.c.mesures && l.c.plateforme !== 'TikTok' && l.m.couverture)
    const cout = somme(metas, (l) => l.cout)
    return ensemble && ensemble.couverture > 0 && metas.length > 0 && metas.every((l) => l.cout > 0)
      ? { genre: 'chiffres', lignes: [{ haut: daPrecis((cout / ensemble.couverture) * 1000), bas: 'Par 1\u00a0000 comptes Meta' }] }
      : TIRET
  }
  if (cle === 'consomme') {
    // Une campagne rattachée sans bon de commande (rapport) n'a pas de consommé.
    const lancees = lignes.filter((l) => l.lancee && l.c.budget_id)
    return lancees.length ? { genre: 'chiffres', fort: true, lignes: [{ haut: da(somme(lancees, (l) => l.c.consomme_da)), bas: TOTAL }] } : TIRET
  }
  if (PAR_RESULTAT.has(cle)) {
    const avec = lignes.filter((l) => (cle === 'objectif_calcule' ? l.c.objectif_calcule > 0 : l.lancee && (cle !== 'ecart' || l.c.objectif_calcule > 0)))
    if (avec.length === 0) return TIRET
    const genres = new Set(avec.map((l) => l.resultats))
    if (genres.size > 1) return PLUSIEURS
    const [genre] = genres
    // Une couverture (des personnes touchées) ne s'additionne pas d'une campagne à l'autre.
    if (MESURE_DU_RESULTAT[genre] === 'couverture') return TIRET
    const resultat = somme(avec, (l) => l.c.resultat)
    const objectif = somme(avec, (l) => l.c.objectif_calcule)
    if (cle === 'resultats') return { genre: 'chiffres', lignes: [{ haut: nombre(resultat), bas: genre }] }
    if (cle === 'objectif_calcule') return { genre: 'chiffres', lignes: [{ haut: nombre(objectif), bas: genre }] }
    if (cle === 'cout_resultat') {
      const prix = prixMoyen(avec)
      if (prix !== null) return { genre: 'chiffres', lignes: [{ haut: daPrecis(prix), bas: parResultat(avec[0].objectif) }] }
      const cout = somme(avec, (l) => l.cout)
      return resultat > 0 && cout > 0 ? { genre: 'chiffres', lignes: [{ haut: daPrecis((cout / resultat) * (avec[0].objectif?.cpm ? 1000 : 1)), bas: parResultat(avec[0].objectif) }] } : TIRET
    }
    if (objectif <= 0) return TIRET
    const d = resultat - objectif
    return { genre: 'chiffres', lignes: [{ haut: `${d >= 0 ? '+' : '−'}${nombre(Math.abs(d))}`, bas: `${Math.round((resultat / objectif) * 100)}\u00a0% de l’objectif` }] }
  }
  if (EST_MESURE.has(cle)) {
    const avec = lignes.filter((l) => l.m[cle as Mesure])
    return avec.length ? { genre: 'chiffres', lignes: [{ haut: nombre(somme(avec, (l) => l.m[cle as Mesure] as number)), bas: TOTAL }] } : TIRET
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
