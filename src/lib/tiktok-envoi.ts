import { createHash } from 'node:crypto'
import { PAYS, WILAYAS, lireZone, nomAdSet, partiesObjectif } from './ads'
import { adresseFichier, lireDrive, type FichierDrive } from './drive'
import { contenuDrive } from './google-api'
import { lireAudience, type AudienceMeta } from './meta'
import { CODES_PAYS } from './meta-envoi'
import { BASE_TIKTOK, ErreurTiktok, appelerTiktok, genreErreurTiktok, propreTiktok } from './tiktok-api'

// L'envoi d'une campagne du plan à TikTok, comme à Meta : la campagne, ses ad sets (des « ad groups » chez TikTok) et ses
// pubs y sont créés éteints (en brouillon). Rien ne diffuse avant « Publier sur TikTok ». Jamais de date de fin.
// Rubis ne parle à TikTok que depuis le serveur, avec le jeton de la connexion : jamais de clé dans le navigateur.

const chaine = (v: unknown) => (v === undefined || v === null ? '' : String(v))
const chiffres = (v: unknown) => /^\d{1,32}$/.test(chaine(v))

// ---------- L'objectif ----------

// Ce que TikTok règle pour un objectif du plan. Les autres objectifs se créent dans TikTok, puis se relient.
export type ReglageTiktok = {
  objectif: 'REACH' | 'VIDEO_VIEWS' | 'TRAFFIC'
  optimisation: string
  facturation: string
  // La pub mène au site : chaque ad donne l'adresse du site.
  site: boolean
  // Ce que TikTok optimise, dit simplement.
  nom: string
  // TikTok exige une fréquence pour la couverture : 2 fois tous les 7 jours au plus, comme l'ad set HERO (Ahmad, 23/12/2026).
  frequence?: { fois: number; jours: number }
}
const COUVERTURE: ReglageTiktok = { objectif: 'REACH', optimisation: 'REACH', facturation: 'CPM', site: false, nom: 'Couverture', frequence: { fois: 2, jours: 7 } }
const VUES_6S: ReglageTiktok = { objectif: 'VIDEO_VIEWS', optimisation: 'ENGAGED_VIEW', facturation: 'CPV', site: false, nom: 'Vues de 6 secondes' }
const VUES_2S: ReglageTiktok = { objectif: 'VIDEO_VIEWS', optimisation: 'VIDEO_VIEW', facturation: 'CPV', site: false, nom: 'Vues de 2 secondes' }
const CLICS: ReglageTiktok = { objectif: 'TRAFFIC', optimisation: 'CLICK', facturation: 'CPC', site: true, nom: 'Clics' }

export function reglageTiktok(objectif: string, lieu = ''): ReglageTiktok | null {
  switch (objectif) {
    case 'Notoriété · Couverture':
    case 'Notoriété · Impressions':
      return COUVERTURE
    case 'Notoriété · Vues ThruPlay':
    case 'Interactions · Vues ThruPlay':
      return VUES_6S
    case 'Notoriété · Vues de 2 s':
    case 'Interactions · Vues de 2 s':
      return VUES_2S
    case 'Trafic · Clics sur un lien':
      return lieu === 'Site Web' ? CLICS : null
    default:
      return null
  }
}

// ---------- Le ciblage ----------

// Les lieux de TikTok (pays et provinces), lus une fois toutes les 6 heures par compte et objectif.
type Region = { id: string; nom: string; code: string; niveau: string; parent: string }
const regionsLues = new Map<string, { r: Region[]; le: number }>()
async function regionsTiktok(jeton: string, compte: string, objectif: string): Promise<Region[]> {
  const cle = `${compte}:${objectif}`
  const garde = regionsLues.get(cle)
  if (garde && Date.now() - garde.le < 6 * 3600_000) return garde.r
  const lire = (plus: Record<string, unknown>) =>
    appelerTiktok<{ region_info?: Record<string, unknown>[]; list?: Record<string, unknown>[] }>('/tool/region/', { advertiser_id: compte, placements: ['PLACEMENT_TIKTOK'], objective_type: objectif, ...plus }, jeton)
  let d: Awaited<ReturnType<typeof lire>>
  try {
    d = await lire({ level_range: 'TO_PROVINCE' })
  } catch {
    try {
      d = await lire({})
    } catch {
      return []
    }
  }
  const r = (d.region_info ?? d.list ?? [])
    .map((x) => ({
      id: chaine(x.location_id ?? x.region_id),
      nom: chaine(x.name ?? x.region_name),
      code: chaine(x.region_code).toUpperCase(),
      niveau: chaine(x.level ?? x.area_type ?? x.region_level).toUpperCase(),
      parent: chaine(x.parent_id),
    }))
    .filter((x) => chiffres(x.id))
  if (regionsLues.size > 200) regionsLues.clear()
  if (r.length) regionsLues.set(cle, { r, le: Date.now() })
  return r
}
// Si TikTok ne rend pas sa liste : l'Algérie a l'identifiant GeoNames que TikTok utilise pour les pays.
const PAYS_SECOURS: Record<string, string> = { DZ: '2589581' }
const simple = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '')
// Les wilayas dont TikTok écrit le nom autrement (en anglais).
const NOMS_TIKTOK: Record<string, string> = { Alger: 'Algiers' }

async function lieuxTiktok(jeton: string, compte: string, objectif: string, zone: string, resume: string[], aCompleter: string[]) {
  const { inclus, exclus } = lireZone(zone)
  const liste = await regionsTiktok(jeton, compte, objectif)
  const pays = (code: string) => liste.find((r) => r.code === code && (r.niveau.includes('COUNTRY') || !r.parent || r.parent === '0'))?.id ?? PAYS_SECOURS[code] ?? null
  const ids: string[] = []
  const wilayas: string[] = []
  for (const nom of inclus.length ? inclus : ['Toute l’Algérie']) {
    const code = nom === 'Toute l’Algérie' ? 'DZ' : CODES_PAYS[nom]
    if (code) {
      const id = pays(code)
      if (id) ids.push(id)
      else aCompleter.push(`Pays « ${nom} » : à ajouter dans TikTok`)
      continue
    }
    if ((WILAYAS as readonly string[]).includes(nom)) {
      const dz = pays('DZ')
      const court = (x: string) => simple(x.replace(/ (Province|Wilaya)$/i, '').replace(/^Wilaya (de |d’|d')?/i, ''))
      const cherche = simple(NOMS_TIKTOK[nom] ?? nom)
      const candidates = liste.filter((r) => r.niveau.includes('PROVINCE') && (r.code === 'DZ' || (!!dz && r.parent === dz)))
      const debut = candidates.filter((r) => court(r.nom).startsWith(cherche))
      const trouve = candidates.find((r) => court(r.nom) === cherche) ?? (debut.length === 1 ? debut[0] : undefined)
      if (trouve) wilayas.push(trouve.id)
      else aCompleter.push(`Lieu « ${nom} » : pas trouvé chez TikTok, à ajouter dans TikTok`)
      continue
    }
    aCompleter.push(`${(PAYS as readonly string[]).includes(nom) ? 'Pays' : 'Lieu'} « ${nom} » : à ajouter dans TikTok`)
  }
  for (const nom of exclus) aCompleter.push(`Lieu exclu « ${nom} » : à retirer dans TikTok`)
  // Une wilaya dans un pays déjà ciblé en entier : la wilaya suffit, comme chez Meta.
  const dz = pays('DZ')
  const finaux = wilayas.length ? [...ids.filter((x) => x !== dz), ...wilayas] : ids
  resume.push(`Lieux : ${zone || 'Toute l’Algérie'}`)
  return [...new Set(finaux)]
}

// TikTok cible par tranches d'âge : celles qui couvrent l'âge du plan. Audience Advantage+ (Meta va au-delà des
// suggestions) : de l'âge minimum à 65+, comme Meta le ferait.
const TRANCHES: [string, number, number][] = [
  ['AGE_18_24', 18, 24],
  ['AGE_25_34', 25, 34],
  ['AGE_35_44', 35, 44],
  ['AGE_45_54', 45, 54],
  ['AGE_55_100', 55, 100],
]
function agesTiktok(a: AudienceMeta) {
  const de = Math.max(18, a.advantage ? a.age_min : a.age_de)
  const haut = a.advantage || a.age_a >= 65 ? 100 : a.age_a
  const prises = TRANCHES.filter(([, x, y]) => y >= de && x <= haut)
  const groupes = prises.length ? prises : TRANCHES
  const fin = groupes[groupes.length - 1]
  const bas = groupes[0][1]
  const dessus = fin[0] === 'AGE_55_100' ? (haut >= 65 ? '65+' : '55+') : String(fin[2])
  const exact = bas === de && (fin[0] === 'AGE_55_100' ? haut >= 65 : fin[2] === haut)
  const genre = a.genre === 'hommes' ? ', hommes' : a.genre === 'femmes' ? ', femmes' : ''
  return { groupes: groupes.map(([g]) => g), dit: `Âge : ${bas} à ${dessus} ans${genre}${exact ? '' : ' (TikTok cible par tranches d’âge)'}` }
}
const LANGUES_TIKTOK: Record<string, string> = { Arabe: 'ar', Français: 'fr', Anglais: 'en', Espagnol: 'es', Italien: 'it', Allemand: 'de', Turc: 'tr' }

// ---------- La préparation : tout ce qui sera envoyé, sans rien créer ----------

export type AdGroupPrepare = { id: string; nom: string; ciblage: Record<string, unknown>; resume: string[]; aCompleter: string[] }
export type PreparationTiktok = { reglage: ReglageTiktok | null; adsets: AdGroupPrepare[]; bloquants: string[]; aCompleter: string[] }
type CampagneTiktokAEnvoyer = { nom: string; objectif: string; lieu?: string; zone: string; adsets: { id: string; ordre: number; audience?: unknown }[] }

export async function preparerEnvoiTiktok(jeton: string, compte: string, c: CampagneTiktokAEnvoyer): Promise<PreparationTiktok> {
  const reglage = reglageTiktok(c.objectif, c.lieu ?? '')
  const bloquants: string[] = []
  if (!reglage) bloquants.push(`L’objectif « ${c.objectif} »${c.lieu ? ` vers « ${c.lieu} »` : ''} ne s’envoie pas encore à TikTok : crée cette campagne dans TikTok, puis relie-la.`)
  if (c.adsets.length === 0) bloquants.push('La campagne n’a aucun ad set.')
  const adsets: AdGroupPrepare[] = []
  if (reglage) {
    const { performance } = partiesObjectif(c.objectif)
    for (const s of [...c.adsets].sort((a, b) => a.ordre - b.ordre)) {
      const resume: string[] = []
      const aCompleter: string[] = []
      const nom = nomAdSet(c.nom, s.ordre)
      const a = lireAudience(s.audience, c.zone)
      const lieux = await lieuxTiktok(jeton, compte, reglage.objectif, a.lieux || c.zone, resume, aCompleter)
      if (!lieux.length) bloquants.push(`Ad set ${nom} : aucun de ses lieux ne se trouve chez TikTok. Change ses lieux dans le plan, ou crée la campagne dans TikTok.`)
      const ages = agesTiktok(a)
      resume.push(ages.dit)
      const ciblage: Record<string, unknown> = {
        location_ids: lieux,
        age_groups: ages.groupes,
        gender: a.genre === 'hommes' ? 'GENDER_MALE' : a.genre === 'femmes' ? 'GENDER_FEMALE' : 'GENDER_UNLIMITED',
      }
      if (a.langues.length) {
        const codes = a.langues.map((l) => LANGUES_TIKTOK[l]).filter(Boolean)
        for (const l of a.langues) if (!LANGUES_TIKTOK[l]) aCompleter.push(`Langue « ${l} » : à ajouter dans TikTok`)
        if (codes.length) ciblage.languages = [...new Set(codes)]
        resume.push(`Langues : ${a.langues.join(', ')}`)
      }
      // Les centres d'intérêt et les audiences du plan sont ceux de Meta : TikTok a les siens.
      for (const x of a.interets) aCompleter.push(`Centre d’intérêt « ${x} » : à choisir dans TikTok`)
      for (const x of a.audiences) aCompleter.push(`Audience « ${x} » : à choisir dans TikTok`)
      for (const x of a.exclues) aCompleter.push(`Audience exclue « ${x} » : à choisir dans TikTok`)
      resume.push('Placements manuels : TikTok')
      if (reglage.frequence) resume.push(`Fréquence : ${reglage.frequence.fois} fois tous les ${reglage.frequence.jours} jours au plus`)
      if (performance && performance !== reglage.nom) resume.push(`Optimisé chez TikTok pour : ${reglage.nom}`)
      adsets.push({ id: s.id, nom, ciblage, resume, aCompleter })
    }
  }
  return { reglage, adsets, bloquants, aCompleter: [...new Set(adsets.flatMap((s) => s.aCompleter))] }
}

// TikTok demande au moins 50 $ par jour pour le budget d'une campagne : dans la devise du compte.
export function minimumJourTiktok(devise: string, valeur: number | null): number | null {
  if (devise === 'USD') return 50
  return valeur ? Math.ceil(50 / valeur) : null
}

// La stratégie d'enchère des ad sets, comme sur la page Meta : le coût le plus bas, ou un coût par résultat visé
// (montant dans la devise du compte : pour 1 000 impressions, par vue ou par clic selon l'objectif).
export type EnchereTiktok = { strategie: 'BID_TYPE_NO_BID' | 'BID_TYPE_CUSTOM'; montant?: number }
export const STRATEGIES_TIKTOK: [EnchereTiktok['strategie'], string, string][] = [
  ['BID_TYPE_NO_BID', 'Coût le plus bas', 'TikTok dépense le budget au meilleur coût, sans plafond.'],
  ['BID_TYPE_CUSTOM', 'Coût par résultat cible', 'TikTok vise ce coût moyen par résultat.'],
]
export const uniteEnchereTiktok = (r: ReglageTiktok | null) => (r?.facturation === 'CPV' ? 'par vue' : r?.facturation === 'CPC' ? 'par clic' : 'pour 1 000 impressions')
// L'enchère gardée sur la campagne (colonne « enchere ») : seulement une enchère TikTok, sinon le coût le plus bas.
export function lireEnchereTiktok(v: unknown): EnchereTiktok {
  const e = (v && typeof v === 'object' ? v : {}) as { strategie?: unknown; montant?: unknown }
  const montant = Number(e.montant)
  return e.strategie === 'BID_TYPE_CUSTOM' && Number.isFinite(montant) && montant > 0 ? { strategie: 'BID_TYPE_CUSTOM', montant } : { strategie: 'BID_TYPE_NO_BID' }
}

// ---------- Le compte TikTok de la pub (son « identité ») ----------

export type GenreIdentite = 'CUSTOMIZED_USER' | 'TT_USER' | 'BC_AUTH_TT'
// « video » : la pub peut montrer une vidéo envoyée par Rubis sous ce compte.
export type IdentiteTiktok = { id: string; genre: GenreIdentite; nom: string; photo: string; bc: string; video: boolean }
export const formeIdentite = (id: string) => /^[A-Za-z0-9_.:-]{1,128}$/.test(id)
const identitesLues = new Map<string, { r: IdentiteTiktok[]; le: number }>()

// Les comptes TikTok utilisables sur ce compte pub : ceux reliés au compte pub, ceux donnés au Business Center, et les
// identités personnalisées. Gardés 10 minutes.
export async function listerIdentitesTiktok(jeton: string, compte: string, bc: string): Promise<IdentiteTiktok[]> {
  const cle = `${compte}:${bc}`
  const garde = identitesLues.get(cle)
  if (garde && Date.now() - garde.le < 10 * 60_000) return garde.r
  const lus: IdentiteTiktok[] = []
  let erreur: unknown = null
  const genres: GenreIdentite[] = ['TT_USER', 'BC_AUTH_TT', 'CUSTOMIZED_USER']
  for (const genre of genres) {
    if (genre === 'BC_AUTH_TT' && !chiffres(bc)) continue
    try {
      for (let page = 1; page <= 5; page++) {
        const d = await appelerTiktok<{ identity_list?: Record<string, unknown>[]; list?: Record<string, unknown>[]; page_info?: { total_page?: number } }>(
          '/identity/get/',
          { advertiser_id: compte, identity_type: genre, ...(genre === 'BC_AUTH_TT' ? { identity_authorized_bc_id: bc } : {}), page, page_size: 100 },
          jeton,
        )
        for (const x of d.identity_list ?? d.list ?? []) {
          const id = chaine(x.identity_id)
          if (!formeIdentite(id)) continue
          const photo = chaine(x.profile_image)
          const bcId = chaine(x.identity_authorized_bc_id) || (genre === 'BC_AUTH_TT' ? bc : '')
          lus.push({ id, genre, nom: chaine(x.display_name).slice(0, 200), photo: /^https:\/\//.test(photo) ? photo.slice(0, 2000) : '', bc: chiffres(bcId) ? bcId : '', video: genre === 'CUSTOMIZED_USER' || x.can_push_video !== false })
        }
        if (page >= Number(d.page_info?.total_page ?? 1)) break
      }
    } catch (e) {
      if (e instanceof ErreurTiktok && e.genre === 'jeton') throw e
      erreur = e
    }
  }
  const uniques = [...new Map(lus.map((x) => [`${x.genre}:${x.id}`, x])).values()]
  if (!uniques.length && erreur) throw erreur
  if (identitesLues.size > 100) identitesLues.clear()
  identitesLues.set(cle, { r: uniques, le: Date.now() })
  return uniques
}
// Un même compte TikTok peut arriver par deux accès : relié au compte pub, ou donné au Business Center.
export const nomGenreIdentite = (g: string) => (g === 'CUSTOMIZED_USER' ? 'Identité personnalisée' : g === 'BC_AUTH_TT' ? 'Compte TikTok du Business Center' : 'Compte TikTok relié au compte pub')

// ---------- Créer : la campagne et ses ad sets, éteints ----------

export type ChoixTiktok = { compte: string; budget: number; categorie: string; debut: string | null; enchere: EnchereTiktok }

// L'heure de début, en temps universel comme TikTok l'attend : le début prévu s'il est à venir (minuit en Algérie),
// sinon dans dix minutes. Une campagne éteinte ne diffuse pas avant d'être publiée.
const versTiktok = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ')
function debutTiktok(debut: string | null) {
  const bientot = Date.now() + 10 * 60_000
  const prevu = debut ? Date.parse(`${debut}T00:00:00+01:00`) : Number.NaN
  return versTiktok(new Date(Number.isFinite(prevu) && prevu > bientot ? prevu : bientot))
}

export async function supprimerCampagneTiktok(jeton: string, compte: string, campagne: string) {
  await appelerTiktok('/campaign/status/update/', { advertiser_id: compte, campaign_ids: [campagne], operation_status: 'DELETE' }, jeton, 'POST')
}

// Crée la campagne (budget par jour de la campagne, optimisé par TikTok), puis ses ad sets. Rend ce qui a été créé, et
// l'erreur de TikTok s'il y en a une : une campagne créée reste créée (en brouillon), même si un ad set échoue.
export async function envoyerCampagneTiktok(jeton: string, nom: string, p: PreparationTiktok, choix: ChoixTiktok) {
  if (!p.reglage || p.bloquants.length) throw new ErreurTiktok('Cette campagne ne peut pas être envoyée.', 0, 'autre')
  const d = await appelerTiktok<{ campaign_id?: string | number }>(
    '/campaign/create/',
    {
      advertiser_id: choix.compte,
      campaign_name: nom,
      objective_type: p.reglage.objectif,
      budget_optimize_on: true,
      budget_mode: 'BUDGET_MODE_DAY',
      budget: choix.budget,
      operation_status: 'DISABLE',
      ...(choix.categorie ? { special_industries: [choix.categorie] } : {}),
    },
    jeton,
    'POST',
  )
  const campagne = chaine(d.campaign_id)
  if (!chiffres(campagne)) throw new ErreurTiktok('TikTok n’a pas rendu la campagne créée.', 0, 'autre')
  const r = await creerAdGroupsTiktok(jeton, choix.compte, campagne, p.adsets, p.reglage, choix.debut, choix.enchere)
  // Aucun ad set accepté : la campagne vide est retirée de TikTok tout de suite, pour ne jamais laisser une coquille.
  if (r.erreur && r.adgroups.length === 0) {
    await supprimerCampagneTiktok(jeton, choix.compte, campagne).catch(() => null)
    throw r.erreur
  }
  return { campagne, ...r }
}

// Les ad sets d'une campagne déjà sur TikTok : ceux de l'envoi, ou ceux que TikTok avait refusés (« seulement »).
export async function creerAdGroupsTiktok(jeton: string, compte: string, campagne: string, adsets: AdGroupPrepare[], reglage: ReglageTiktok, debut: string | null, enchere: EnchereTiktok, seulement?: string[]) {
  const crees: { id: string; tiktok: string }[] = []
  try {
    for (const g of adsets) {
      if (seulement && !seulement.includes(g.id)) continue
      const d = await appelerTiktok<{ adgroup_id?: string | number }>(
        '/adgroup/create/',
        {
          advertiser_id: compte,
          campaign_id: campagne,
          adgroup_name: g.nom,
          placement_type: 'PLACEMENT_TYPE_NORMAL',
          placements: ['PLACEMENT_TIKTOK'],
          ...g.ciblage,
          // Jamais de date de fin : la diffusion commence au jour prévu (ou dès la publication), et c'est toi qui l'arrêtes.
          schedule_type: 'SCHEDULE_FROM_NOW',
          schedule_start_time: debutTiktok(debut),
          optimization_goal: reglage.optimisation,
          billing_event: reglage.facturation,
          // Coût par résultat cible : TikTok vise ce coût (pour 1 000 impressions, par vue ou par clic selon l'objectif).
          bid_type: enchere.strategie === 'BID_TYPE_CUSTOM' && enchere.montant ? 'BID_TYPE_CUSTOM' : 'BID_TYPE_NO_BID',
          ...(enchere.strategie === 'BID_TYPE_CUSTOM' && enchere.montant ? { bid_price: enchere.montant } : {}),
          ...(reglage.frequence ? { frequency: reglage.frequence.fois, frequency_schedule: reglage.frequence.jours } : {}),
          ...(reglage.site ? { promotion_type: 'WEBSITE' } : {}),
          operation_status: 'DISABLE',
        },
        jeton,
        'POST',
      )
      const id = chaine(d.adgroup_id)
      if (!chiffres(id)) throw new ErreurTiktok('TikTok n’a pas rendu l’ad set créé.', 0, 'autre')
      crees.push({ id: g.id, tiktok: id })
    }
    return { adgroups: crees, erreur: null as ErreurTiktok | null }
  } catch (e) {
    return { adgroups: crees, erreur: e instanceof ErreurTiktok ? e : new ErreurTiktok('TikTok ne répond pas', 0, 'autre') }
  }
}

// ---------- Les pubs : la vidéo de Drive et le texte de l'ad, créées éteintes ----------

export type AdTiktokAEnvoyer = {
  id: string
  nom: string
  adgroup: string | null
  texte: string
  lien_type: string
  lien_url: string
  // Le lien de destination avec ses UTM (site web seulement).
  lien_final: string
  drive_url: string
  // Le créatif vient de la bibliothèque de Meta : il ne sert pas pour TikTok.
  meta_media: boolean
  creatif: string
  cta: string
  format: string
}

// Ce qui manque à un ad pour devenir une pub sur TikTok, avant même d'ouvrir Drive.
export function manqueAdTiktok(ad: AdTiktokAEnvoyer, reglage: ReglageTiktok | null): string | null {
  if (!ad.adgroup) return 'Son ad set n’est pas encore sur TikTok.'
  if (ad.creatif !== 'valide') return 'Son créatif n’est pas validé.'
  if (ad.format === 'carrousel') return 'Un carrousel ne s’envoie pas à TikTok : une pub TikTok montre une vidéo.'
  if (!ad.drive_url) return ad.meta_media ? 'Son créatif vient de Meta : ajoute la vidéo dans Drive pour TikTok.' : 'Il n’a pas de créatif : ajoute la vidéo ou un lien Drive.'
  const texte = ad.texte.trim()
  if (!texte) return 'Il n’a pas de texte : écris-le sur l’ad.'
  const n = [...texte].length
  if (n > 100) return `Son texte fait ${n} caractères : TikTok en prend 100 au plus. Raccourcis-le sur l’ad.`
  if (reglage?.site && !ad.lien_final) return 'La pub mène au site : donne l’adresse du site sur l’ad.'
  return null
}

// Le bouton et l'adresse de la pub, quand l'ad mène à un site. Sans site, la pub n'a pas de bouton.
const CTA_TIKTOK = new Set(['LEARN_MORE', 'SHOP_NOW', 'SIGN_UP', 'CONTACT_US', 'APPLY_NOW', 'BOOK_NOW', 'ORDER_NOW', 'GET_QUOTE', 'SUBSCRIBE', 'WATCH_NOW', 'DOWNLOAD'])
function actionTiktok(ad: AdTiktokAEnvoyer) {
  if (!/^https?:\/\//i.test(ad.lien_final)) return null
  return { lien: ad.lien_final, cta: CTA_TIKTOK.has(ad.cta) ? ad.cta : 'LEARN_MORE' }
}

// Un fichier envoyé à TikTok (multipart), avec la même lecture des réponses que les autres appels.
async function envoyerFichierTiktok<T>(chemin: string, formulaire: FormData, jeton: string, attente: number): Promise<T> {
  let r: Response
  try {
    r = await fetch(`${BASE_TIKTOK}${chemin}`, { method: 'POST', headers: { 'Access-Token': jeton }, body: formulaire, cache: 'no-store', signal: AbortSignal.timeout(attente) })
  } catch (e) {
    throw new ErreurTiktok(`TikTok ne répond pas (${e instanceof Error ? e.name : 'réseau'})`, 0, 'autre')
  }
  const lu = (await r.json().catch(() => null)) as { code?: number; message?: string; data?: T } | null
  if (!lu || typeof lu.code !== 'number') throw new ErreurTiktok(`Réponse illisible de TikTok (HTTP ${r.status})`, r.status, r.status === 429 ? 'limite' : 'autre')
  if (lu.code !== 0) {
    const message = propreTiktok(String(lu.message ?? 'erreur'))
    throw new ErreurTiktok(message, lu.code, genreErreurTiktok(lu.code, message))
  }
  return (lu.data ?? {}) as T
}

// TikTok veut un nom de fichier qui ne sert qu'une fois sur le compte : le nom de l'ad, et l'instant de l'envoi.
const nomFichier = (nom: string) => `${nom.slice(0, 80)}_${Date.now().toString(36)}`
const VIDEO_MAX = 250 * 1024 * 1024
const mo = (octets: number) => Math.round(octets / 1048576)

// La vidéo, lue en entier dans Drive (mon Drive connecté pour un fichier privé : rien n'est rendu public).
async function contenuVideo(f: FichierDrive, proprio: string | null): Promise<ArrayBuffer> {
  if ((f.taille ?? 0) > VIDEO_MAX) throw new Error(`La vidéo pèse ${mo(f.taille ?? 0)} Mo : Rubis envoie à TikTok des vidéos de ${mo(VIDEO_MAX)} Mo au plus. Allège-la, puis réessaie.`)
  const r = f.prive && proprio ? await contenuDrive(proprio, f.id, undefined, 300_000) : await fetch(adresseFichier(f.id), { cache: 'no-store', signal: AbortSignal.timeout(300_000) })
  if (!r.ok || (r.headers.get('content-type') ?? '').startsWith('text/html')) throw new Error(f.prive ? 'La vidéo ne se lit pas dans Drive.' : 'La vidéo ne s’ouvre pas dans Drive : elle doit être partagée avec « Tout le monde avec le lien ».')
  const tampon = await r.arrayBuffer()
  if (tampon.byteLength > VIDEO_MAX) throw new Error(`La vidéo pèse ${mo(tampon.byteLength)} Mo : Rubis envoie à TikTok des vidéos de ${mo(VIDEO_MAX)} Mo au plus. Allège-la, puis réessaie.`)
  return tampon
}

// Les vidéos déjà envoyées à TikTok (fichier Drive → vidéo TikTok) : un nouvel essai reprend la même vidéo.
const videosEnvoyees = new Map<string, { video: string; couverture: string }>()
async function envoyerVideoTiktok(jeton: string, compte: string, f: FichierDrive, proprio: string | null, nom: string) {
  const cle = `${compte}:${f.id}`
  const deja = videosEnvoyees.get(cle)
  if (deja) return deja
  const tampon = await contenuVideo(f, proprio)
  const formulaire = new FormData()
  formulaire.set('advertiser_id', compte)
  formulaire.set('upload_type', 'UPLOAD_BY_FILE')
  formulaire.set('video_signature', createHash('md5').update(Buffer.from(tampon)).digest('hex'))
  formulaire.set('file_name', nomFichier(nom))
  formulaire.set('video_file', new Blob([tampon]), f.nom)
  const d = await envoyerFichierTiktok<unknown>('/file/video/ad/upload/', formulaire, jeton, 300_000)
  const v = (Array.isArray(d) ? d[0] : ((d as { list?: unknown[] } | null)?.list?.[0] ?? d)) as Record<string, unknown> | undefined
  const video = chaine(v?.video_id)
  if (!video) throw new ErreurTiktok('TikTok n’a pas gardé la vidéo.', 0, 'autre')
  const r = { video, couverture: chaine(v?.video_cover_url) }
  if (videosEnvoyees.size > 500) videosEnvoyees.delete(videosEnvoyees.keys().next().value as string)
  videosEnvoyees.set(cle, r)
  return r
}

// La couverture de la pub : une image tirée de la vidéo elle-même (elle a toujours le format de la vidéo).
async function couvertureTiktok(jeton: string, compte: string, video: string, adresse: string, nom: string): Promise<string> {
  let url = /^https:\/\//.test(adresse) ? adresse : ''
  if (!url) {
    const d = await appelerTiktok<{ list?: { url?: string }[] }>('/file/video/suggestcover/', { advertiser_id: compte, video_id: video, poster_number: 1 }, jeton).catch(() => null)
    url = chaine(d?.list?.[0]?.url)
  }
  if (!/^https:\/\//.test(url)) throw new ErreurTiktok('TikTok n’a pas encore d’image de couverture pour la vidéo : réessaie dans une minute.', 0, 'autre')
  const d = await appelerTiktok<{ image_id?: string }>('/file/image/ad/upload/', { advertiser_id: compte, upload_type: 'UPLOAD_BY_URL', image_url: url, file_name: nomFichier(`${nom}_couverture`) }, jeton, 'POST', 120_000)
  const image = chaine(d.image_id)
  if (!image) throw new ErreurTiktok('TikTok n’a pas gardé l’image de couverture.', 0, 'autre')
  return image
}

export type IdentiteChoisie = { id: string; genre: string; bc: string }
export type PubTiktokCreee = { ad: string; tiktok: string }
export type PubTiktokRatee = { ad: string; nom: string; raison: string }

// Crée les pubs éteintes, une par ad du plan : la vidéo, sa couverture, puis la pub. Un ad qui échoue n'arrête pas les autres.
// « proprio » : le compte dont le Drive connecté sert à lire les créatifs (moi).
export async function creerPubsTiktok(jeton: string, compte: string, reglage: ReglageTiktok | null, identite: IdentiteChoisie, ads: AdTiktokAEnvoyer[], proprio: string | null) {
  const creees: PubTiktokCreee[] = []
  const ratees: PubTiktokRatee[] = []
  for (const ad of ads) {
    const manque = manqueAdTiktok(ad, reglage)
    if (manque) {
      ratees.push({ ad: ad.id, nom: ad.nom, raison: manque })
      continue
    }
    let etape = 'vidéo'
    try {
      const drive = await lireDrive(ad.drive_url, proprio)
      if (drive.probleme) throw new Error(drive.probleme)
      const videos = drive.fichiers.filter((f) => f.genre === 'video')
      if (videos.length === 0) throw new Error(drive.fichiers.length ? 'Le créatif est une image : sur TikTok, une pub montre une vidéo.' : 'Le créatif ne contient aucune vidéo.')
      if (videos.length > 1) throw new Error(`Le créatif contient ${videos.length} vidéos : une pub prend une vidéo. Il faut un dossier par pub.`)
      const { video, couverture } = await envoyerVideoTiktok(jeton, compte, videos[0], proprio, ad.nom)
      etape = 'couverture'
      const image = await couvertureTiktok(jeton, compte, video, couverture, ad.nom)
      etape = 'pub'
      const action = actionTiktok(ad)
      const d = await appelerTiktok<{ ad_ids?: (string | number)[]; creatives?: { ad_id?: string | number }[] }>(
        '/ad/create/',
        {
          advertiser_id: compte,
          adgroup_id: ad.adgroup,
          creatives: [
            {
              ad_name: ad.nom,
              identity_type: identite.genre,
              identity_id: identite.id,
              ...(identite.genre === 'BC_AUTH_TT' && identite.bc ? { identity_authorized_bc_id: identite.bc } : {}),
              ad_format: 'SINGLE_VIDEO',
              video_id: video,
              image_ids: [image],
              ad_text: ad.texte.trim(),
              ...(action ? { call_to_action: action.cta, landing_page_url: action.lien } : {}),
              operation_status: 'DISABLE',
            },
          ],
        },
        jeton,
        'POST',
        120_000,
      )
      const id = chaine(d.ad_ids?.[0] ?? d.creatives?.[0]?.ad_id)
      if (!chiffres(id)) throw new ErreurTiktok('TikTok n’a pas rendu la pub créée.', 0, 'autre')
      creees.push({ ad: ad.id, tiktok: id })
    } catch (e) {
      ratees.push({ ad: ad.id, nom: ad.nom, raison: `${e instanceof Error ? e.message : 'TikTok ne répond pas.'} (étape : ${etape}${e instanceof ErreurTiktok && e.code ? `, code ${e.code}` : ''})` })
    }
  }
  return { creees, ratees }
}

// ---------- Publier : la campagne, ses ad sets et ses pubs passent en diffusion ----------

export type ObjetSurTiktok = { id: string; nom: string; etat: string; statut: string; adgroup: string }
export type EtatSurTiktok = { campagne: ObjetSurTiktok; adgroups: ObjetSurTiktok[]; ads: ObjetSurTiktok[] }
const CHEMINS = { campagne: '/campaign/get/', adgroup: '/adgroup/get/', ad: '/ad/get/' } as const

// Un niveau de la campagne, lu à l'instant chez TikTok (supprimés compris ; sans ce filtre si TikTok le refuse).
async function lireNiveau(jeton: string, compte: string, niveau: keyof typeof CHEMINS, campagne: string): Promise<ObjetSurTiktok[]> {
  const lire = async (tous: boolean) => {
    const sortie: ObjetSurTiktok[] = []
    for (let page = 1; page <= 10; page++) {
      const d = await appelerTiktok<{ list?: Record<string, unknown>[]; page_info?: { total_page?: number } }>(
        CHEMINS[niveau],
        { advertiser_id: compte, filtering: { campaign_ids: [campagne], ...(tous ? { primary_status: 'STATUS_ALL' } : {}) }, page, page_size: 1000 },
        jeton,
      )
      for (const x of d.list ?? []) {
        const id = chaine(niveau === 'campagne' ? x.campaign_id : niveau === 'adgroup' ? x.adgroup_id : x.ad_id)
        if (!chiffres(id)) continue
        sortie.push({ id, nom: chaine(niveau === 'campagne' ? x.campaign_name : niveau === 'adgroup' ? x.adgroup_name : x.ad_name), etat: chaine(x.operation_status), statut: chaine(x.secondary_status), adgroup: chaine(x.adgroup_id) })
      }
      if (page >= Number(d.page_info?.total_page ?? 1)) break
    }
    return sortie
  }
  try {
    return await lire(true)
  } catch (e) {
    if (e instanceof ErreurTiktok && (e.genre === 'jeton' || e.genre === 'limite')) throw e
    return lire(false)
  }
}

// L'état réel sur TikTok, lu à l'instant : rien n'est pris dans la lecture de l'heure. Juste après une création, TikTok
// peut mettre quelques secondes à rendre la campagne, ses ad sets ou ses pubs : tant qu'il en manque par rapport à ce
// que Rubis a créé (« attendus »), elle se relit, deux fois au plus.
export async function lireEtatSurTiktok(jeton: string, compte: string, campagne: string, attendus = { adgroups: 0, ads: 0 }): Promise<EtatSurTiktok> {
  let lu: EtatSurTiktok | null = null
  for (let essai = 0; essai < 3; essai++) {
    if (essai) await new Promise((ok) => setTimeout(ok, 1500))
    const [campagnes, adgroups, ads] = await Promise.all([lireNiveau(jeton, compte, 'campagne', campagne), lireNiveau(jeton, compte, 'adgroup', campagne), lireNiveau(jeton, compte, 'ad', campagne)])
    const c = campagnes.find((x) => x.id === campagne)
    if (!c) continue
    lu = { campagne: c, adgroups, ads }
    if (adgroups.length >= attendus.adgroups && ads.length >= attendus.ads) return lu
  }
  if (lu) return lu
  throw new ErreurTiktok('La campagne n’est pas sur ce compte pub de TikTok', 0, 'autre')
}
// Ce que Rubis a créé chez TikTok pour une campagne du plan : ses ad sets et ses pubs reliés.
export const creesParRubis = (c: { adsets: { tiktok_adgroup_id: string | null; ads: { tiktok_ad_id: string | null }[] }[] }) => ({
  adgroups: c.adsets.filter((s) => s.tiktok_adgroup_id).length,
  ads: c.adsets.reduce((n, s) => n + s.ads.filter((a) => a.tiktok_ad_id).length, 0),
})

const supprime = (o: ObjetSurTiktok) => o.etat === 'DELETE' || o.statut.toUpperCase().includes('DELETE')
const refusee = (o: ObjetSurTiktok) => /AUDIT_DENY|REJECT|NOT_PASS/.test(o.statut.toUpperCase())

// Ce qui empêche de publier, et ce qui sera allumé. Une pub refusée ou supprimée n'est jamais rallumée.
export function verifierPublicationTiktok(e: EtatSurTiktok) {
  const bloquants: string[] = []
  const adgroups = e.adgroups.filter((x) => !supprime(x))
  const ads = e.ads.filter((x) => !supprime(x))
  if (supprime(e.campagne)) bloquants.push('La campagne est supprimée sur TikTok.')
  if (adgroups.length === 0) bloquants.push('La campagne n’a aucun ad set sur TikTok.')
  for (const g of adgroups) if (!ads.some((a) => a.adgroup === g.id)) bloquants.push(`L’ad set « ${g.nom} » n’a aucune pub : crée ses pubs depuis Rubis ou ajoute-les dans TikTok.`)
  for (const a of ads.filter(refusee)) bloquants.push(`La pub « ${a.nom} » est refusée par TikTok : corrige-la dans TikTok.`)
  return {
    bloquants,
    adgroups: adgroups.filter((x) => x.etat === 'DISABLE'),
    ads: ads.filter((x) => x.etat === 'DISABLE' && !refusee(x)),
    campagne: e.campagne.etat === 'DISABLE',
  }
}

// Allume les pubs, puis les ad sets, puis la campagne en dernier : rien ne diffuse avant que tout soit prêt.
// Rend ce qui a été allumé, et l'erreur de TikTok s'il y en a une (ce qui est allumé reste allumé, la campagne reste éteinte).
export async function publierSurTiktok(jeton: string, compte: string, campagne: string, a: ReturnType<typeof verifierPublicationTiktok>) {
  const allumes: string[] = []
  const allumer = async (chemin: string, champ: string, ids: string[]) => {
    for (let i = 0; i < ids.length; i += 20) {
      const lot = ids.slice(i, i + 20)
      await appelerTiktok(chemin, { advertiser_id: compte, [champ]: lot, operation_status: 'ENABLE' }, jeton, 'POST')
      allumes.push(...lot)
    }
  }
  try {
    await allumer('/ad/status/update/', 'ad_ids', a.ads.map((x) => x.id))
    await allumer('/adgroup/status/update/', 'adgroup_ids', a.adgroups.map((x) => x.id))
    if (a.campagne) await allumer('/campaign/status/update/', 'campaign_ids', [campagne])
    return { allumes, erreur: null as ErreurTiktok | null }
  } catch (e) {
    return { allumes, erreur: e instanceof ErreurTiktok ? e : new ErreurTiktok('TikTok ne répond pas', 0, 'autre') }
  }
}

// ---------- Dire l'état ----------

type Ton = 'ok' | 'attention' | 'alerte' | 'neutre' | 'discret'
// L'état de diffusion d'une campagne, d'un ad set ou d'une pub sur TikTok. Un ad set s'accorde au masculin.
export function diffusionTiktok(o: { etat: string; statut: string }, masculin = false): { label: string; ton: Ton } {
  const st = o.statut.toUpperCase()
  const accord = (f: string, m: string) => (masculin ? m : f)
  if (o.etat === 'DELETE' || st.includes('DELETE')) return { label: accord('Supprimée', 'Supprimé'), ton: 'discret' }
  if (/AUDIT_DENY|REJECT|NOT_PASS/.test(st)) return { label: accord('Refusée par TikTok', 'Refusé par TikTok'), ton: 'alerte' }
  if (o.etat === 'DISABLE') return { label: 'En pause', ton: 'neutre' }
  if (/(CAMPAIGN|ADGROUP)_DISABLE$/.test(st)) return { label: st.includes('CAMPAIGN_DISABLE') ? 'Campagne en pause' : 'Ad set en pause', ton: 'neutre' }
  if (st.endsWith('_DISABLE')) return { label: 'En pause', ton: 'neutre' }
  if (/AUDIT|REVIEW/.test(st)) return { label: 'En examen', ton: 'attention' }
  if (/BUDGET_EXCEED|BALANCE/.test(st)) return { label: 'Budget ou solde épuisé', ton: 'alerte' }
  if (/TIME_DONE|_DONE$/.test(st)) return { label: accord('Terminée', 'Terminé'), ton: 'discret' }
  if (/NOT_START|NO_SCHEDULE/.test(st)) return { label: accord('Pas encore commencée', 'Pas encore commencé'), ton: 'attention' }
  if (/NOT_DELIVER/.test(st)) return { label: 'Ne diffuse pas', ton: 'attention' }
  if (o.etat === 'ENABLE') return { label: 'En diffusion', ton: 'ok' }
  return { label: st ? st.toLowerCase().replace(/_/g, ' ') : 'État inconnu', ton: 'discret' }
}

// TikTok Ads Manager, ouvert sur les campagnes du compte.
export const lienAdsManagerTiktok = (compte: string) => `https://ads.tiktok.com/i18n/perf/campaign?aadvid=${encodeURIComponent(compte)}`
