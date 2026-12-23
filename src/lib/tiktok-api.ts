import { identifiantTiktok, secretTiktok } from './tiktok-cle'

// Les appels de Rubis à l'API de TikTok for Business (Marketing API v1.3). Lecture seule ici : rien n'est créé ni modifié
// chez TikTok depuis ce fichier (l'envoi d'une campagne passe par tiktok-envoi.ts, avec le même appel).
// Chaque réponse porte un « code » : 0 quand tout va bien.

export const BASE_TIKTOK = 'https://business-api.tiktok.com/open_api/v1.3'
const BASE = BASE_TIKTOK

// « jeton » : la connexion n'est plus valable (reconnecter) ; « limite » : TikTok demande de ralentir ; « droit » : un droit manque.
export type GenreErreurTiktok = 'jeton' | 'limite' | 'droit' | 'autre'
export class ErreurTiktok extends Error {
  constructor(
    message: string,
    readonly code: number,
    readonly genre: GenreErreurTiktok,
  ) {
    super(message)
  }
}

export const genreErreurTiktok = (code: number, message: string): GenreErreurTiktok => {
  if (code === 40100 || /too many|frequen|rate limit/i.test(message)) return 'limite'
  if ([40102, 40104, 40105, 40106].includes(code) || /access.?token/i.test(message)) return 'jeton'
  if (/permission|scope|not authorized|unauthori/i.test(message)) return 'droit'
  return 'autre'
}
// Jamais un jeton ni un secret dans un message gardé : ce qui ressemble à une clé est coupé.
export const propreTiktok = (m: string) => m.replace(/[A-Za-z0-9_|-]{24,}/g, '…').slice(0, 400)

type Reponse<T> = { code?: number; message?: string; data?: T }

// « attente » : le temps laissé à TikTok pour répondre (45 secondes, plus pour une création qui porte un fichier).
export async function appelerTiktok<T>(chemin: string, params: Record<string, unknown>, jeton: string | null, methode: 'GET' | 'POST' = 'GET', attente = 45_000): Promise<T> {
  return appeler<T>(chemin, params, jeton, methode, attente)
}

async function appeler<T>(chemin: string, params: Record<string, unknown>, jeton: string | null, methode: 'GET' | 'POST' = 'GET', attente = 45_000): Promise<T> {
  const url = new URL(`${BASE}${chemin}`)
  const entetes: Record<string, string> = {}
  if (jeton) entetes['Access-Token'] = jeton
  let corps: string | undefined
  if (methode === 'GET') {
    // Les listes et les objets partent en JSON, comme TikTok les attend dans l'adresse.
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) url.searchParams.set(k, typeof v === 'string' ? v : JSON.stringify(v))
  } else {
    entetes['Content-Type'] = 'application/json'
    corps = JSON.stringify(params)
  }
  let r: Response
  try {
    r = await fetch(url, { method: methode, headers: entetes, body: corps, cache: 'no-store', signal: AbortSignal.timeout(attente) })
  } catch (e) {
    throw new ErreurTiktok(`TikTok ne répond pas (${e instanceof Error ? e.name : 'réseau'})`, 0, 'autre')
  }
  const lu = (await r.json().catch(() => null)) as Reponse<T> | null
  if (!lu || typeof lu.code !== 'number') throw new ErreurTiktok(`Réponse illisible de TikTok (HTTP ${r.status})`, r.status, r.status === 429 ? 'limite' : 'autre')
  if (lu.code !== 0) {
    const message = propreTiktok(String(lu.message ?? 'erreur'))
    throw new ErreurTiktok(message, lu.code, genreErreurTiktok(lu.code, message))
  }
  return (lu.data ?? {}) as T
}

const n = (v: unknown) => {
  const x = typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.'))
  return Number.isFinite(x) ? x : 0
}
const s = (v: unknown) => (v === undefined || v === null ? '' : String(v))
// « 2026-06-17 10:20:30 » (heure de TikTok) ou un nombre de secondes : un instant ISO, sinon vide.
const instant = (v: unknown): string | null => {
  if (v === undefined || v === null || v === '') return null
  if (typeof v === 'number' || /^\d{9,11}$/.test(String(v))) {
    const d = new Date(Number(v) * 1000)
    return Number.isNaN(d.getTime()) ? null : d.toISOString()
  }
  const t = String(v).trim()
  const d = new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(t) ? `${t.replace(' ', 'T')}Z` : t)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

// ---------- Connexion ----------

// Le code reçu au retour de la fenêtre de TikTok s'échange contre un jeton, avec le Secret de l'application.
// Ce jeton ne se périme pas : TikTok le garde tant que la connexion n'est pas retirée.
export async function echangerCodeTiktok(code: string) {
  const d = await appeler<{ access_token?: string; advertiser_ids?: (string | number)[]; scope?: (string | number)[] }>(
    '/oauth2/access_token/',
    { app_id: identifiantTiktok(), secret: secretTiktok(), auth_code: code },
    null,
    'POST',
  )
  if (!d.access_token) throw new ErreurTiktok('TikTok n’a pas rendu de jeton', 0, 'autre')
  return { jeton: d.access_token, comptes: (d.advertiser_ids ?? []).map(String), portees: (d.scope ?? []).map(String) }
}

// « Déconnecter » : TikTok retire l'accès de l'application à mes comptes.
export async function retirerAccesTiktok(jeton: string) {
  await appeler('/oauth2/revoke_token/', { app_id: identifiantTiktok(), secret: secretTiktok(), access_token: jeton }, jeton, 'POST')
}

// ---------- Comptes pub ----------

export type CompteTiktokLu = { id: string; nom: string; devise: string; fuseau: string; etat: string; bc_id: string; bc_nom: string; cree_le: string | null }

// Les comptes pub donnés à Rubis, avec leur devise, leur état et leur Business Center quand TikTok le dit.
export async function lireComptesTiktok(jeton: string): Promise<CompteTiktokLu[]> {
  const donnes = await appeler<{ list?: { advertiser_id: string | number; advertiser_name?: string }[] }>('/oauth2/advertiser/get/', { app_id: identifiantTiktok(), secret: secretTiktok() }, jeton)
  const liste = (donnes.list ?? []).map((a) => ({ id: s(a.advertiser_id), nom: s(a.advertiser_name) })).filter((a) => /^\d{1,32}$/.test(a.id))
  if (!liste.length) return []
  // Le détail des comptes, par paquets de 100 (la limite de TikTok).
  const infos = new Map<string, Record<string, unknown>>()
  for (let i = 0; i < liste.length; i += 100) {
    const d = await appeler<{ list?: Record<string, unknown>[] }>('/advertiser/info/', { advertiser_ids: liste.slice(i, i + 100).map((a) => a.id) }, jeton)
    for (const x of d.list ?? []) infos.set(s(x.advertiser_id), x)
  }
  // Les Business Centers et leurs comptes : un droit que TikTok peut ne pas donner. Sans lui, Rubis s'en passe.
  const bcDe = new Map<string, { id: string; nom: string }>()
  const bcs = await appeler<{ list?: { bc_info?: { bc_id?: string | number; name?: string } }[] }>('/bc/get/', { page: 1, page_size: 50 }, jeton).catch(() => ({ list: [] as { bc_info?: { bc_id?: string | number; name?: string } }[] }))
  const nomsBc = new Map<string, string>()
  for (const b of bcs.list ?? []) {
    const id = s(b.bc_info?.bc_id)
    if (!id) continue
    nomsBc.set(id, s(b.bc_info?.name))
    const actifs = await appeler<{ list?: { asset_id?: string | number }[] }>('/bc/asset/get/', { bc_id: id, asset_type: 'ADVERTISER', page: 1, page_size: 200 }, jeton).catch(() => ({ list: [] as { asset_id?: string | number }[] }))
    for (const a of actifs.list ?? []) bcDe.set(s(a.asset_id), { id, nom: s(b.bc_info?.name) })
  }
  return liste.map((a) => {
    const x = infos.get(a.id) ?? {}
    const proprio = s(x.owner_bc_id)
    const bc = bcDe.get(a.id) ?? (proprio ? { id: proprio, nom: nomsBc.get(proprio) ?? '' } : { id: '', nom: '' })
    return {
      id: a.id,
      nom: s(x.name) || a.nom,
      devise: s(x.currency),
      fuseau: s(x.display_timezone) || s(x.timezone),
      etat: s(x.status),
      bc_id: bc.id,
      // Sans le droit de lire les Business Centers, son nom manque : celui de la société du compte le remplace.
      bc_nom: bc.id ? bc.nom || s(x.company) : '',
      cree_le: instant(x.create_time),
    }
  })
}

// ---------- Campagnes, ad groups et pubs ----------

export type ObjetTiktok = {
  id: string
  campagne_id: string
  adgroup_id: string
  nom: string
  objectif: string
  etat: string
  statut: string
  budget: number | null
  mode_budget: string
  debut: string | null
  fin: string | null
  cree_le: string | null
  modifie_le: string | null
  video_id: string
  texte: string
}
const CHEMINS = { campagne: '/campaign/get/', adgroup: '/adgroup/get/', ad: '/ad/get/' } as const

// Tous les objets d'un niveau, page par page (1 000 par page). Rubis demande aussi ceux qui sont supprimés : leurs chiffres
// comptent dans les totaux. Si TikTok refuse ce filtre, il les relit sans lui.
export async function lireObjetsTiktok(jeton: string, compte: string, niveau: keyof typeof CHEMINS): Promise<ObjetTiktok[]> {
  const lire = async (filtre: boolean) => {
    const objets: ObjetTiktok[] = []
    for (let page = 1; page <= 50; page++) {
      const d = await appeler<{ list?: Record<string, unknown>[]; page_info?: { total_page?: number } }>(
        CHEMINS[niveau],
        { advertiser_id: compte, page, page_size: 1000, ...(filtre ? { filtering: { primary_status: 'STATUS_ALL' } } : {}) },
        jeton,
      )
      for (const x of d.list ?? []) {
        const id = s(niveau === 'campagne' ? x.campaign_id : niveau === 'adgroup' ? x.adgroup_id : x.ad_id)
        if (!/^\d{1,32}$/.test(id)) continue
        objets.push({
          id,
          campagne_id: s(x.campaign_id),
          adgroup_id: s(x.adgroup_id),
          nom: s(niveau === 'campagne' ? x.campaign_name : niveau === 'adgroup' ? x.adgroup_name : x.ad_name).slice(0, 500),
          objectif: s(x.objective_type),
          etat: s(x.operation_status),
          statut: s(x.secondary_status),
          budget: x.budget === undefined || x.budget === null || x.budget === '' ? null : n(x.budget),
          mode_budget: s(x.budget_mode),
          debut: instant(x.schedule_start_time),
          fin: instant(x.schedule_end_time),
          cree_le: instant(x.create_time),
          modifie_le: instant(x.modify_time),
          video_id: s(x.video_id),
          texte: s(x.ad_text).slice(0, 2000),
        })
      }
      if (page >= Number(d.page_info?.total_page ?? 1)) break
    }
    return objets
  }
  try {
    return await lire(true)
  } catch (e) {
    if (e instanceof ErreurTiktok && (e.genre === 'jeton' || e.genre === 'limite')) throw e
    return lire(false)
  }
}

// ---------- Chiffres ----------

// Les mesures que Rubis garde, et leur nom chez TikTok.
export const MESURES_TIKTOK = {
  depense: 'spend',
  impressions: 'impressions',
  clics: 'clicks',
  lectures: 'video_play_actions',
  vues_2s: 'video_watched_2s',
  vues_6s: 'video_watched_6s',
  p25: 'video_views_p25',
  p50: 'video_views_p50',
  p75: 'video_views_p75',
  p100: 'video_views_p100',
  jaime: 'likes',
  commentaires: 'comments',
  partages: 'shares',
  abonnes: 'follows',
  visites_profil: 'profile_visits',
  conversions: 'conversion',
} as const
export type MesuresTiktok = Record<keyof typeof MESURES_TIKTOK, number>
export const mesuresDe = (m: Record<string, unknown>): MesuresTiktok => {
  const r = {} as MesuresTiktok
  for (const [cle, nom] of Object.entries(MESURES_TIKTOK)) r[cle as keyof MesuresTiktok] = n(m[nom])
  return r
}

type LigneRapport = { dimensions: Record<string, string>; metrics: Record<string, unknown> }

// Un rapport de TikTok, page par page. « depuis toujours » : tous les chiffres depuis le début (rapport de base seulement).
// Une période avec le jour en découpe ne dépasse pas 30 jours ; sans le jour, pas plus de 365.
export async function lireRapportTiktok(
  jeton: string,
  p: { compte: string; type: 'BASIC' | 'AUDIENCE'; niveau: 'AUCTION_CAMPAIGN' | 'AUCTION_ADGROUP' | 'AUCTION_AD'; dimensions: string[]; mesures: string[]; debut?: string; fin?: string; depuisToujours?: boolean },
): Promise<LigneRapport[]> {
  const lignes: LigneRapport[] = []
  for (let page = 1; page <= 200; page++) {
    const d = await appeler<{ list?: { dimensions?: Record<string, unknown>; metrics?: Record<string, unknown> }[]; page_info?: { total_page?: number } }>(
      '/report/integrated/get/',
      {
        advertiser_id: p.compte,
        report_type: p.type,
        data_level: p.niveau,
        dimensions: p.dimensions,
        metrics: p.mesures,
        ...(p.depuisToujours ? { query_lifetime: true } : { start_date: p.debut, end_date: p.fin }),
        page,
        page_size: 1000,
      },
      jeton,
    )
    for (const x of d.list ?? []) {
      const dims: Record<string, string> = {}
      for (const [k, v] of Object.entries(x.dimensions ?? {})) dims[k] = s(v)
      lignes.push({ dimensions: dims, metrics: x.metrics ?? {} })
    }
    if (page >= Number(d.page_info?.total_page ?? 1)) break
  }
  return lignes
}

// Les totaux depuis le début d'un niveau : les mesures, plus la couverture et la répétition (sans doublon chez TikTok).
export async function lireTotauxTiktok(jeton: string, compte: string, niveau: 'AUCTION_CAMPAIGN' | 'AUCTION_ADGROUP' | 'AUCTION_AD') {
  const dimension = niveau === 'AUCTION_CAMPAIGN' ? 'campaign_id' : niveau === 'AUCTION_ADGROUP' ? 'adgroup_id' : 'ad_id'
  const lignes = await lireRapportTiktok(jeton, { compte, type: 'BASIC', niveau, dimensions: [dimension], mesures: [...Object.values(MESURES_TIKTOK), 'reach', 'frequency'], depuisToujours: true })
  return lignes
    .map((l) => ({ id: l.dimensions[dimension] ?? '', ...mesuresDe(l.metrics), couverture: n(l.metrics.reach), repetition: l.metrics.frequency === undefined ? null : n(l.metrics.frequency) }))
    .filter((l) => /^\d{1,32}$/.test(l.id))
}

// La couverture sans doublon de campagnes d'un même compte, et leurs impressions : le total que TikTok calcule pour ces
// campagnes (enable_total_metrics), une personne touchée par plusieurs campagnes n'y comptant qu'une fois. TikTok refuse le
// filtre sur les campagnes au niveau du compte (23/12/2026) : demandé au niveau des campagnes, filtré sur elles (100 au plus),
// depuis le début, à défaut sur leur période (« du », « au », 365 jours au plus). Un total égal à la somme des couvertures
// de plusieurs campagnes serait une addition, pas une couverture sans doublon : il n'est pas rendu. Rien de lisible : une
// erreur qui dit pourquoi.
export async function lireCouvertureEnsembleTiktok(jeton: string, compte: string, campagnes: string[], du: string | null, au: string | null): Promise<{ couverture: number; impressions: number }> {
  if (campagnes.length === 0 || campagnes.length > 100) throw new ErreurTiktok(`Couverture : ${campagnes.length} campagnes (1 à 100)`, 0, 'autre')
  type Reponse = { list?: { metrics?: Record<string, unknown> }[]; total_metrics?: Record<string, unknown> }
  const demander = (periode: Record<string, unknown>) =>
    appeler<Reponse>(
      '/report/integrated/get/',
      {
        advertiser_id: compte,
        report_type: 'BASIC',
        data_level: 'AUCTION_CAMPAIGN',
        dimensions: ['campaign_id'],
        metrics: ['reach', 'impressions'],
        filtering: [{ field_name: 'campaign_ids', filter_type: 'IN', filter_value: JSON.stringify(campagnes) }],
        enable_total_metrics: true,
        ...periode,
        page: 1,
        page_size: 1000,
      },
      jeton,
    )
  const lire = (d: Reponse): { couverture: number; impressions: number } | string => {
    const total = d.total_metrics
    if (!total) return 'sans total'
    const couverture = Math.round(n(total.reach))
    if (couverture <= 0) return 'total sans couverture'
    const lignes = d.list ?? []
    const somme = lignes.reduce((x, l) => x + Math.round(n(l.metrics?.reach)), 0)
    if (lignes.length > 1 && couverture >= somme) return 'total additionné'
    return { couverture, impressions: Math.round(n(total.impressions)) }
  }
  let premier = 'vide'
  try {
    const lu = lire(await demander({ query_lifetime: true }))
    if (typeof lu !== 'string') return lu
    premier = lu
  } catch (e) {
    if (e instanceof ErreurTiktok && (e.genre === 'jeton' || e.genre === 'limite')) throw e
    premier = e instanceof Error ? e.message : 'erreur'
  }
  if (!du || !au) throw new ErreurTiktok(`Couverture illisible (depuis le début : ${premier} ; pas de période)`, 0, 'autre')
  const lu = lire(await demander({ start_date: du, end_date: au }))
  if (typeof lu === 'string') throw new ErreurTiktok(`Couverture illisible (depuis le début : ${premier} ; période : ${lu})`, 0, 'autre')
  return lu
}

// Les chiffres de chaque pub, jour par jour, sur une période d'au plus 30 jours.
export async function lireJoursTiktok(jeton: string, compte: string, debut: string, fin: string) {
  const lignes = await lireRapportTiktok(jeton, { compte, type: 'BASIC', niveau: 'AUCTION_AD', dimensions: ['ad_id', 'stat_time_day'], mesures: Object.values(MESURES_TIKTOK), debut, fin })
  return lignes
    .map((l) => ({ ad_id: l.dimensions.ad_id ?? '', jour: (l.dimensions.stat_time_day ?? '').slice(0, 10), ...mesuresDe(l.metrics) }))
    .filter((l) => /^\d{1,32}$/.test(l.ad_id) && /^\d{4}-\d{2}-\d{2}$/.test(l.jour))
}

// L'âge et le genre, la région et l'emplacement de chaque campagne, sur une période d'au plus 365 jours.
export const DECOUPES_TIKTOK: { genre: 'age_genre' | 'region' | 'emplacement'; dimensions: string[] }[] = [
  { genre: 'age_genre', dimensions: ['age', 'gender'] },
  { genre: 'region', dimensions: ['province_id'] },
  { genre: 'emplacement', dimensions: ['placement'] },
]
export async function lireRepartitionsTiktok(jeton: string, compte: string, decoupe: (typeof DECOUPES_TIKTOK)[number], debut: string, fin: string) {
  const lignes = await lireRapportTiktok(jeton, { compte, type: 'AUDIENCE', niveau: 'AUCTION_CAMPAIGN', dimensions: ['campaign_id', ...decoupe.dimensions], mesures: ['spend', 'impressions', 'clicks', 'conversion'], debut, fin })
  return lignes
    .map((l) => ({
      campagne_id: l.dimensions.campaign_id ?? '',
      cle: decoupe.dimensions.map((d) => l.dimensions[d] ?? '').join(' · '),
      depense: n(l.metrics.spend),
      impressions: n(l.metrics.impressions),
      clics: n(l.metrics.clicks),
      conversions: n(l.metrics.conversion),
    }))
    .filter((l) => /^\d{1,32}$/.test(l.campagne_id) && l.cle)
}
