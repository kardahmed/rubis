import { VERSION, identifiantMeta, jetonApp, preuve, secretMeta } from './meta-cle'

// Les appels à Meta (API Graph). Tout part du serveur de Rubis : le jeton et la clé secrète ne passent jamais par le navigateur,
// et ne s'écrivent dans aucun journal.

const HOTE = 'graph.facebook.com'
const BASE = `https://${HOTE}/${VERSION}`

// Une erreur rendue par Meta. Son genre dit quoi faire : « jeton » = reconnecter, « limite » = attendre, « droit » = permission manquante.
export class ErreurMeta extends Error {
  constructor(
    message: string,
    readonly code: number,
    readonly sous: number,
    readonly genre: 'jeton' | 'limite' | 'droit' | 'autre',
  ) {
    super(message)
    this.name = 'ErreurMeta'
  }
}

const LIMITES = [4, 17, 32, 341, 613, 80000, 80001, 80002, 80003, 80004, 80005, 80006, 80008, 80014]
const genreDe = (code: number): ErreurMeta['genre'] =>
  code === 190 || code === 102 || code === 2500 ? 'jeton' : LIMITES.includes(code) ? 'limite' : code === 3 || code === 10 || (code >= 200 && code <= 299) ? 'droit' : 'autre'

// La phrase à montrer à l'écran, sans détail technique.
export function phraseErreurMeta(e: unknown) {
  if (!(e instanceof ErreurMeta)) return 'La lecture de Meta n’a pas abouti. Réessaie.'
  if (e.genre === 'jeton') return 'Meta a fermé la connexion. Reconnecte Meta.'
  if (e.genre === 'limite') return 'Meta demande d’attendre un peu avant la prochaine lecture. Réessaie dans quelques minutes.'
  if (e.genre === 'droit') return 'Meta refuse cette lecture : il manque une permission. Reconnecte Meta et accepte tout ce qui est demandé.'
  return 'Meta a répondu par une erreur. Réessaie.'
}

type Valeur = string | number | boolean | undefined
export type Params = Record<string, Valeur>
// « corps » : les paramètres partent dans le corps de la requête (un visuel est trop long pour l'adresse).
// « formulaire » : un envoi en plusieurs parties (un morceau de vidéo), sur l'adresse des vidéos de Meta.
type Options = { jeton?: string; methode?: 'GET' | 'POST' | 'DELETE'; attente?: number; corps?: boolean; formulaire?: FormData; video?: boolean }

// Ce que Meta dit de notre consommation dans sa dernière réponse, en pourcentage de son plafond.
// La lecture s'arrête d'elle-même avant le plafond, et reprend à la lecture suivante.
let usage = 0
export const usageMeta = () => usage
// Quand Meta demande d'attendre, il dit souvent dans combien de minutes on retrouve l'accès : c'est l'heure du prochain essai.
let attente = 0
export const attenteMeta = () => attente
const PARTS = ['call_count', 'total_cputime', 'total_time', 'acc_id_util_pct']
function noterUsage(entetes: Headers) {
  let max = 0
  let minutes = 0
  const voir = (v: unknown) => {
    if (!v || typeof v !== 'object') return
    for (const [cle, valeur] of Object.entries(v as Record<string, unknown>)) {
      if (PARTS.includes(cle) && typeof valeur === 'number' && Number.isFinite(valeur)) max = Math.max(max, valeur)
      else if (cle === 'estimated_time_to_regain_access' && typeof valeur === 'number' && Number.isFinite(valeur)) minutes = Math.max(minutes, valeur)
      else voir(valeur)
    }
  }
  let vu = false
  for (const nom of ['x-app-usage', 'x-ad-account-usage', 'x-business-use-case-usage']) {
    const brut = entetes.get(nom)
    if (!brut) continue
    try {
      voir(JSON.parse(brut))
      vu = true
    } catch {
      // Un en-tête illisible ne dit rien : on l'ignore.
    }
  }
  if (vu) {
    usage = max
    attente = minutes
  }
}

export async function appelerMeta<T>(chemin: string, params: Params = {}, o: Options = {}): Promise<T> {
  const base = o.video ? `https://graph-video.facebook.com/${VERSION}` : BASE
  const url = new URL(chemin.startsWith('https://') ? chemin : `${base}/${chemin.replace(/^\/+/, '')}`)
  // Jamais ailleurs que chez Meta : une adresse de « page suivante » venue d'une réponse est vérifiée comme les autres.
  if (url.protocol !== 'https:' || (url.hostname !== HOTE && url.hostname !== 'graph-video.facebook.com')) throw new ErreurMeta('Adresse refusée', 0, 0, 'autre')
  const corps: URLSearchParams | FormData | null = o.formulaire ?? (o.corps ? new URLSearchParams() : null)
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') (corps ?? url.searchParams).set(k, String(v))
  if (o.jeton) {
    url.searchParams.set('access_token', o.jeton)
    url.searchParams.set('appsecret_proof', preuve(o.jeton))
  }
  let reponse: Response
  try {
    reponse = await fetch(url, { method: o.methode ?? 'GET', cache: 'no-store', signal: AbortSignal.timeout(o.attente ?? 25000), ...(corps ? { body: corps } : {}) })
  } catch {
    throw new ErreurMeta('Meta ne répond pas', 0, 0, 'autre')
  }
  noterUsage(reponse.headers)
  const reponseLue = (await reponse.json().catch(() => null)) as { error?: { message?: unknown; code?: unknown; error_subcode?: unknown } } | null
  if (!reponse.ok || !reponseLue || reponseLue.error) {
    const e = reponseLue?.error as { message?: unknown; code?: unknown; error_subcode?: unknown; error_user_title?: unknown; error_user_msg?: unknown } | undefined
    const code = Number(e?.code ?? 0) || 0
    // Meta donne souvent l'explication utile à part (« error_user_msg ») : elle passe avant le message technique.
    const utile = [e?.error_user_title, e?.error_user_msg].filter((x) => typeof x === 'string' && x).join(' : ')
    const message = utile || (typeof e?.message === 'string' ? e.message : `Réponse ${reponse.status}`)
    throw new ErreurMeta(message.slice(0, 400), code, Number(e?.error_subcode ?? 0) || 0, genreDe(code))
  }
  return reponseLue as T
}

type Feuille<T> = { data?: T[]; paging?: { cursors?: { after?: string }; next?: string } }

// Toutes les lignes d'une liste, page après page. « max » évite de tourner sans fin sur un très gros compte.
export async function toutMeta<T>(chemin: string, params: Params, jeton: string, max = 2000, attente?: number): Promise<T[]> {
  const lignes: T[] = []
  let apres: string | undefined
  for (let tour = 0; tour < 400; tour++) {
    const feuille = await appelerMeta<Feuille<T>>(chemin, { ...params, after: apres }, { jeton, attente })
    lignes.push(...(feuille.data ?? []))
    apres = feuille.paging?.next ? feuille.paging.cursors?.after : undefined
    if (!apres || lignes.length >= max) break
  }
  return lignes
}

// Meta écrit ses dates « 2026-07-15T20:03:11+0200 » : le décalage reçoit ses deux points avant lecture.
export const instant = (v: unknown) => {
  if (typeof v !== 'string' || !v) return null
  const d = new Date(v.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'))
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

// ---------- La connexion ----------

type JetonRecu = { access_token?: string; expires_in?: number }
const lireJeton = (r: JetonRecu) => {
  if (!r.access_token) throw new ErreurMeta('Meta n’a pas rendu de jeton', 0, 0, 'autre')
  return { jeton: r.access_token, dure: Number(r.expires_in ?? 0) || 0 }
}

// Le code rendu par la fenêtre de Meta s'échange contre un jeton, avec la clé secrète de l'application.
export async function echangerCode(code: string, retour: string) {
  return lireJeton(await appelerMeta<JetonRecu>('oauth/access_token', { client_id: identifiantMeta(), redirect_uri: retour, client_secret: secretMeta(), code }))
}

// Un jeton court s'échange contre un jeton long (environ 60 jours).
export async function allongerJeton(jeton: string) {
  return lireJeton(await appelerMeta<JetonRecu>('oauth/access_token', { grant_type: 'fb_exchange_token', client_id: identifiantMeta(), client_secret: secretMeta(), fb_exchange_token: jeton }))
}

// Ce que Meta dit d'un jeton : pour quelle application, pour qui, valable ou non, jusqu'à quand.
export async function examinerJeton(jeton: string) {
  const r = await appelerMeta<{ data?: { app_id?: string; user_id?: string; is_valid?: boolean; expires_at?: number; data_access_expires_at?: number } }>('debug_token', { input_token: jeton }, { jeton: jetonApp() })
  const d = r.data ?? {}
  // Deux échéances possibles : celle du jeton, et celle de l'accès aux données. La plus proche compte. Zéro = pas de date.
  const fins = [Number(d.expires_at ?? 0), Number(d.data_access_expires_at ?? 0)].filter((s) => s > 0)
  return {
    app: String(d.app_id ?? ''),
    personne: String(d.user_id ?? ''),
    valable: d.is_valid === true,
    expire: fins.length ? new Date(Math.min(...fins) * 1000).toISOString() : null,
  }
}

export async function lireProfilMeta(jeton: string) {
  const r = await appelerMeta<{ id?: string; name?: string }>('me', { fields: 'id,name' }, { jeton })
  return { id: String(r.id ?? ''), nom: String(r.name ?? '') }
}

// Ce que la personne a accordé et refusé dans la fenêtre de Meta.
export async function lirePermissions(jeton: string) {
  const lignes = await toutMeta<{ permission?: string; status?: string }>('me/permissions', { limit: 100 }, jeton, 200)
  const noms = (statut: string) => lignes.filter((l) => l.status === statut && l.permission).map((l) => String(l.permission))
  return { accordees: noms('granted'), refusees: noms('declined') }
}

export type CompteLu = { id: string; nom: string; devise: string; fuseau: string; etat: number; bm_id: string; bm_nom: string; cree_le: string | null }
type CompteBrut = { account_id?: string; name?: string; currency?: string; timezone_name?: string; account_status?: number; created_time?: string; business?: { id?: string; name?: string } }

// Tous les comptes pub auxquels le profil a accès. Le BM de chaque compte ne vient que si Meta veut bien le donner.
export async function lireComptesMeta(jeton: string): Promise<CompteLu[]> {
  const champs = 'account_id,name,currency,timezone_name,account_status,created_time'
  let bruts: CompteBrut[]
  try {
    bruts = await toutMeta<CompteBrut>('me/adaccounts', { fields: `${champs},business{id,name}`, limit: 100 }, jeton)
  } catch (e) {
    if (e instanceof ErreurMeta && (e.genre === 'jeton' || e.genre === 'limite')) throw e
    bruts = await toutMeta<CompteBrut>('me/adaccounts', { fields: champs, limit: 100 }, jeton)
  }
  return bruts
    .filter((c) => /^\d{1,32}$/.test(String(c.account_id ?? '')))
    .map((c) => ({
      id: String(c.account_id),
      nom: String(c.name ?? '').slice(0, 200),
      devise: String(c.currency ?? '').slice(0, 8),
      fuseau: String(c.timezone_name ?? '').slice(0, 64),
      etat: Number(c.account_status ?? 0) || 0,
      bm_id: /^\d{1,32}$/.test(String(c.business?.id ?? '')) ? String(c.business?.id) : '',
      bm_nom: String(c.business?.name ?? '').slice(0, 200),
      cree_le: instant(c.created_time),
    }))
}

export type PageLue = { id: string; nom: string; categorie: string; photo: string; instagram: string }

// Toutes les pages que le profil gère.
export async function lirePagesMeta(jeton: string): Promise<PageLue[]> {
  // Sa photo (une adresse de Meta, renouvelée à chaque lecture) et le compte Instagram professionnel relié, s'il y en a un.
  type Brute = { id?: string; name?: string; category?: string; picture?: { data?: { url?: string } }; instagram_business_account?: { username?: string; id?: string } }
  const brutes = await toutMeta<Brute>('me/accounts', { fields: 'id,name,category,picture.type(square){url}', limit: 100 }, jeton)
  // Instagram demande parfois une permission de plus : s'il est refusé, les pages se lisent quand même, sans Instagram.
  const ig = await toutMeta<Brute>('me/accounts', { fields: 'id,instagram_business_account{id,username}', limit: 100 }, jeton).catch(() => [] as Brute[])
  const igDe = new Map(ig.map((p) => [String(p.id), p.instagram_business_account]))
  return brutes
    .filter((p) => /^\d{1,32}$/.test(String(p.id ?? '')))
    .map((p) => {
      const photo = String(p.picture?.data?.url ?? '')
      const compteIg = igDe.get(String(p.id))
      return {
        id: String(p.id),
        nom: String(p.name ?? '').slice(0, 200),
        categorie: String(p.category ?? '').slice(0, 120),
        photo: /^https:\/\/[a-z0-9.-]+\.(fbcdn\.net|facebook\.com)\//i.test(photo) ? photo.slice(0, 1000) : '',
        instagram: compteIg ? String(compteIg.username || compteIg.id || '').slice(0, 60) : '',
      }
    })
}

// Retire à Rubis tout ce que le profil lui avait accordé : chez Meta, l'application n'a plus accès à rien.
export async function retirerAcces(jeton: string) {
  await appelerMeta<{ success?: boolean }>('me/permissions', {}, { jeton, methode: 'DELETE' })
}

// ---------- La structure d'un compte : campagnes, ad sets, pubs ----------

const numero = (v: unknown) => (/^\d{1,32}$/.test(String(v ?? '')) ? String(v) : '')
const mot = (v: unknown, max = 80) => String(v ?? '').slice(0, max)
const entier = (v: unknown) => {
  if (v === undefined || v === null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? Math.round(n) : null
}
const objetJson = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})

type Brut = Record<string, unknown>
export type LigneBase = Record<string, string | number | boolean | null | object>

// Meta ne rend pas les objets archivés sans qu'on les demande : un deuxième appel les ajoute. S'il échoue, ce n'est pas grave.
async function listeAvecArchives(chemin: string, params: Params, jeton: string) {
  const lignes = await toutMeta<Brut>(chemin, params, jeton, 20000, 40000)
  const archives = await toutMeta<Brut>(chemin, { ...params, effective_status: '["ARCHIVED"]' }, jeton, 20000, 40000).catch((e) => {
    if (e instanceof ErreurMeta && (e.genre === 'jeton' || e.genre === 'limite')) throw e
    return [] as Brut[]
  })
  const vus = new Set(lignes.map((l) => String(l.id)))
  return [...lignes, ...archives.filter((l) => !vus.has(String(l.id)))]
}

export async function lireCampagnesMeta(jeton: string, compte: string): Promise<LigneBase[]> {
  const bruts = await listeAvecArchives(`act_${compte}/campaigns`, { fields: 'id,name,objective,status,effective_status,buying_type,daily_budget,lifetime_budget,start_time,stop_time,created_time,updated_time', limit: 200 }, jeton)
  return bruts
    .filter((c) => numero(c.id))
    .map((c) => ({
      id: numero(c.id),
      compte_id: compte,
      nom: mot(c.name, 300),
      objectif: mot(c.objective),
      statut: mot(c.status),
      etat: mot(c.effective_status),
      achat: mot(c.buying_type),
      budget_jour: entier(c.daily_budget),
      budget_total: entier(c.lifetime_budget),
      debut: instant(c.start_time),
      fin: instant(c.stop_time),
      cree_le: instant(c.created_time),
      modifie_le: instant(c.updated_time),
    }))
}

export async function lireAdSetsMeta(jeton: string, compte: string): Promise<LigneBase[]> {
  const champs = 'id,name,campaign_id,status,effective_status,optimization_goal,destination_type,billing_event,daily_budget,lifetime_budget,start_time,end_time,targeting,promoted_object,adset_schedule,learning_stage_info,created_time,updated_time'
  const bruts = await listeAvecArchives(`act_${compte}/adsets`, { fields: champs, limit: 100 }, jeton)
  return bruts
    .filter((a) => numero(a.id))
    .map((a) => ({
      id: numero(a.id),
      compte_id: compte,
      campagne_id: numero(a.campaign_id),
      nom: mot(a.name, 300),
      statut: mot(a.status),
      etat: mot(a.effective_status),
      but: mot(a.optimization_goal),
      destination: mot(a.destination_type),
      facturation: mot(a.billing_event),
      budget_jour: entier(a.daily_budget),
      budget_total: entier(a.lifetime_budget),
      debut: instant(a.start_time),
      fin: instant(a.end_time),
      ciblage: objetJson(a.targeting),
      objet: objetJson(a.promoted_object),
      horaires: Array.isArray(a.adset_schedule) ? a.adset_schedule : [],
      // En apprentissage, sorti, ou limité (maquette validée le 27/12/2026) : Media buying le dit comme le Gestionnaire.
      apprentissage: mot((a.learning_stage_info as { status?: unknown } | null | undefined)?.status, 40),
      cree_le: instant(a.created_time),
      modifie_le: instant(a.updated_time),
    }))
}

export async function lireAdsMeta(jeton: string, compte: string): Promise<LigneBase[]> {
  const bruts = await listeAvecArchives(`act_${compte}/ads`, { fields: 'id,name,campaign_id,adset_id,status,effective_status,creative{id},created_time,updated_time', limit: 200 }, jeton)
  return bruts
    .filter((a) => numero(a.id))
    .map((a) => ({
      id: numero(a.id),
      compte_id: compte,
      campagne_id: numero(a.campaign_id),
      adset_id: numero(a.adset_id),
      nom: mot(a.name, 300),
      statut: mot(a.status),
      etat: mot(a.effective_status),
      creatif_id: numero((a.creative as { id?: unknown } | undefined)?.id),
      cree_le: instant(a.created_time),
      modifie_le: instant(a.updated_time),
    }))
}

// ---------- Les créatifs ----------

// Une adresse d'image rendue par Meta : gardée seulement si elle est bien chez Meta, en https.
const imageMeta = (v: unknown) => {
  if (typeof v !== 'string' || v.length > 2000) return ''
  try {
    const u = new URL(v)
    return u.protocol === 'https:' && /(^|\.)(fbcdn\.net|facebook\.com|fbsbx\.com|cdninstagram\.com)$/.test(u.hostname) ? v : ''
  } catch {
    return ''
  }
}
const stop = (e: unknown) => e instanceof ErreurMeta && (e.genre === 'jeton' || e.genre === 'limite')

export type CreatifAd = { id: string; genre: 'video' | 'image' | ''; vignette: string; video_id: string; image_hash: string; texte: string }
// L'apparence de chaque pub du compte : vidéo ou image, sa vignette (480 px), son texte.
export async function lireCreatifsAdsMeta(jeton: string, compte: string): Promise<CreatifAd[]> {
  const bruts = await listeAvecArchives(`act_${compte}/ads`, { fields: 'id,creative.thumbnail_width(480).thumbnail_height(480){thumbnail_url,image_url,image_hash,object_type,video_id,body}', limit: 100 }, jeton)
  return bruts
    .filter((a) => numero(a.id))
    .map((a) => {
      const c = (a.creative ?? {}) as Record<string, unknown>
      const video = numero(c.video_id)
      const hash = String(c.image_hash ?? '')
      return {
        id: numero(a.id),
        genre: video || c.object_type === 'VIDEO' ? 'video' : a.creative ? 'image' : '',
        vignette: imageMeta(c.thumbnail_url) || imageMeta(c.image_url),
        video_id: video,
        image_hash: /^[a-f0-9]{16,64}$/i.test(hash) ? hash : '',
        texte: mot(c.body, 2000),
      }
    })
}

// La page Facebook de chaque pub du compte (Créatifs, filtre par page, 16/12/2026) : celle au nom de qui la pub est publiée.
// Meta la dit par « actor_id », et par la publication de la pub (« effective_object_story_id » : la page est devant le tiret bas).
export async function lirePagesAdsMeta(jeton: string, compte: string): Promise<{ id: string; page_id: string }[]> {
  const lire = (champs: string) => listeAvecArchives(`act_${compte}/ads`, { fields: `id,creative{${champs}}`, limit: 200 }, jeton)
  const bruts = await lire('actor_id,effective_object_story_id').catch((e) => {
    if (e instanceof ErreurMeta && (e.genre === 'jeton' || e.genre === 'limite')) throw e
    return lire('effective_object_story_id')
  })
  return bruts
    .filter((a) => numero(a.id))
    .map((a) => {
      const c = (a.creative ?? {}) as Record<string, unknown>
      return { id: numero(a.id), page_id: numero(c.actor_id) || numero(String(c.effective_object_story_id ?? '').split('_')[0]) }
    })
    .filter((a) => a.page_id)
}

// Les pages au nom desquelles ce compte a déjà diffusé, avec leur nom : la page d'un client que mon profil ne gère pas y est aussi.
export async function lirePagesPromuesMeta(jeton: string, compte: string): Promise<Map<string, string>> {
  const brutes = await toutMeta<Brut>(`act_${compte}/promote_pages`, { fields: 'id,name', limit: 200 }, jeton, 2000, 20000)
  return new Map(brutes.flatMap((p) => (numero(p.id) && mot(p.name, 200).trim() ? [[numero(p.id), mot(p.name, 200).trim()] as [string, string]] : [])))
}

// Les pages d'un Business Manager, avec leur nom : celles qu'il possède et celles que ses clients lui ont partagées.
// « refus » reçoit ce que Meta a refusé, pour le journal des lectures.
export async function lirePagesDuBmMeta(jeton: string, bm: string, refus: (arete: string, e: unknown) => PromiseLike<unknown>): Promise<Map<string, string>> {
  const noms = new Map<string, string>()
  for (const arete of ['client_pages', 'owned_pages']) {
    const brutes = await toutMeta<Brut>(`${bm}/${arete}`, { fields: 'id,name', limit: 200 }, jeton, 2000, 20000).catch(async (e) => {
      if (e instanceof ErreurMeta && (e.genre === 'jeton' || e.genre === 'limite')) throw e
      await refus(arete, e)
      return [] as Brut[]
    })
    for (const p of brutes) if (numero(p.id) && mot(p.name, 200).trim()) noms.set(numero(p.id), mot(p.name, 200).trim())
  }
  return noms
}

// Le nom des pages que mes comptes ne listent pas (la page d'un client, par exemple). Une page illisible reste sans nom.
export async function lireNomsPagesMeta(jeton: string, ids: string[]): Promise<Map<string, string>> {
  const noms = new Map<string, string>()
  const garder = (id: string, x: { name?: unknown } | undefined) => {
    const nom = mot(x?.name, 200).trim()
    if (nom) noms.set(id, nom)
  }
  for (let i = 0; i < ids.length; i += 40) {
    const lot = ids.slice(i, i + 40)
    try {
      const r = await appelerMeta<Record<string, { name?: unknown }>>('', { ids: lot.join(','), fields: 'name' }, { jeton })
      for (const [id, x] of Object.entries(r)) garder(id, x)
    } catch (e) {
      if (e instanceof ErreurMeta && (e.genre === 'jeton' || e.genre === 'limite')) throw e
      // Une seule page illisible fait refuser tout le lot : on relit alors page par page.
      await Promise.all(
        lot.map((id) =>
          appelerMeta<{ name?: unknown }>(id, { fields: 'name' }, { jeton })
            .then((x) => garder(id, x))
            .catch(() => null),
        ),
      )
    }
  }
  return noms
}

// Les tags de chaque campagne du compte (ses « étiquettes » chez Meta) : l'attribution en lot y lit le client.
export async function lireEtiquettesCampagnesMeta(jeton: string, compte: string): Promise<{ id: string; etiquettes: string[] }[]> {
  const bruts = await listeAvecArchives(`act_${compte}/campaigns`, { fields: 'id,adlabels', limit: 200 }, jeton)
  return bruts
    .filter((c) => numero(c.id))
    .map((c) => {
      const brutes = c.adlabels as { data?: { name?: unknown }[] } | { name?: unknown }[] | undefined
      const liste = Array.isArray(brutes) ? brutes : (brutes?.data ?? [])
      return { id: numero(c.id), etiquettes: [...new Set(liste.map((e) => mot(e?.name, 120).trim()).filter(Boolean))].slice(0, 20) }
    })
}

export type FormatMedia = { largeur: number; hauteur: number; duree: number | null }
// La taille et la durée des vidéos : elles ne changent pas, Rubis ne les lit qu'une fois. Une vidéo que Meta refuse de montrer garde 0.
export async function lireFormatsVideosMeta(jeton: string, ids: string[]): Promise<Map<string, FormatMedia>> {
  const sortie = new Map<string, FormatMedia>()
  type Video = { format?: unknown; length?: unknown }
  const garder = (id: string, v: Video | undefined) => {
    const tailles = (Array.isArray(v?.format) ? (v.format as { width?: unknown; height?: unknown }[]) : []).map((x) => ({ l: Math.round(nombre(x?.width)), h: Math.round(nombre(x?.height)) })).filter((x) => x.l > 0 && x.h > 0)
    const grande = tailles.sort((a, b) => b.l * b.h - a.l * a.h)[0]
    const duree = nombre(v?.length)
    sortie.set(id, { largeur: grande?.l ?? 0, hauteur: grande?.h ?? 0, duree: duree > 0 ? Math.round(duree * 100) / 100 : null })
  }
  for (let i = 0; i < ids.length; i += 25) {
    const lot = ids.slice(i, i + 25)
    try {
      const r = await appelerMeta<Record<string, Video>>('', { ids: lot.join(','), fields: 'format,length' }, { jeton })
      for (const id of lot) garder(id, r[id])
    } catch (e) {
      if (stop(e)) throw e
      // Une seule vidéo refusée fait refuser tout le lot : on relit alors une par une.
      for (const id of lot) {
        const v = await appelerMeta<Video>(id, { fields: 'format,length' }, { jeton }).catch((e2) => {
          if (stop(e2)) throw e2
          return undefined
        })
        garder(id, v)
      }
    }
  }
  return sortie
}

// La taille des images du compte, par empreinte. Une image que Meta ne retrouve pas garde 0.
export async function lireFormatsImagesMeta(jeton: string, compte: string, hashes: string[]): Promise<Map<string, FormatMedia>> {
  const sortie = new Map<string, FormatMedia>()
  for (let i = 0; i < hashes.length; i += 50) {
    const lot = hashes.slice(i, i + 50)
    const r = await appelerMeta<{ data?: { hash?: unknown; width?: unknown; height?: unknown }[] }>(`act_${compte}/adimages`, { hashes: JSON.stringify(lot), fields: 'hash,width,height', limit: 100 }, { jeton })
    for (const x of r.data ?? []) if (typeof x.hash === 'string') sortie.set(x.hash, { largeur: Math.round(nombre(x.width)), hauteur: Math.round(nombre(x.height)), duree: null })
    for (const h of lot) if (!sortie.has(h)) sortie.set(h, { largeur: 0, hauteur: 0, duree: null })
  }
  return sortie
}

// L'aperçu d'une pub, comme Meta la montre dans le fil d'un téléphone : l'adresse d'une page de Meta, à afficher dans un cadre.
export async function apercuPubMeta(jeton: string, ad: string): Promise<{ src: string; largeur: number; hauteur: number } | null> {
  const r = await appelerMeta<{ data?: { body?: unknown }[] }>(`${ad}/previews`, { ad_format: 'MOBILE_FEED_STANDARD' }, { jeton })
  const corps = String(r.data?.[0]?.body ?? '')
  const brut = /<iframe[^>]*\ssrc="([^"]+)"/i.exec(corps)?.[1]?.replace(/&amp;/g, '&')
  if (!brut) return null
  try {
    const u = new URL(brut)
    // Jamais autre chose qu'une page de Meta dans le cadre.
    if (u.protocol !== 'https:' || !/(^|\.)facebook\.com$/.test(u.hostname)) return null
    const cote = (nom: string, defaut: number) => {
      const n = Number(new RegExp(`\\s${nom}="(\\d{2,4})"`, 'i').exec(corps)?.[1])
      return Number.isFinite(n) && n >= 200 && n <= 1200 ? n : defaut
    }
    return { src: u.toString(), largeur: cote('width', 335), hauteur: cote('height', 600) }
  } catch {
    return null
  }
}

// ---------- Les chiffres ----------

const nombre = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}
type Action = { action_type?: unknown; value?: unknown }
const actionsDe = (v: unknown): Action[] => (Array.isArray(v) ? (v as Action[]) : [])
// Une liste d'actions de Meta devient « nom de l'action → nombre ».
const carteActions = (v: unknown) => {
  const carte: Record<string, number> = {}
  for (const a of actionsDe(v)) if (typeof a.action_type === 'string' && a.action_type) carte[a.action_type.slice(0, 120)] = nombre(a.value)
  return carte
}
const somme = (v: unknown) => actionsDe(v).reduce((s, a) => s + nombre(a.value), 0)
// Le résultat tel que Meta le compte : son nom (« actions:… ») et sa valeur.
function resultatDe(v: unknown): { resultats: number | null; resultat_type: string } {
  const r = Array.isArray(v) ? (v[0] as { indicator?: unknown; values?: { value?: unknown }[] } | undefined) : undefined
  const valeur = r && Array.isArray(r.values) ? r.values[0]?.value : undefined
  return { resultats: valeur === undefined || valeur === null || valeur === '' ? null : nombre(valeur), resultat_type: r ? mot(r.indicator, 160) : '' }
}

export type Chiffres = {
  ad_id: string
  adset_id: string
  campagne_id: string
  ad_nom: string
  adset_nom: string
  campagne_nom: string
  debut: string
  fin: string
  depense: number
  impressions: number
  couverture: number
  clics: number
  clics_lien: number
  resultats: number | null
  resultat_type: string
  lectures: number
  vues_3s: number
  thruplays: number
  p25: number
  p50: number
  p75: number
  p95: number
  p100: number
  temps_moyen: number | null
  actions: Record<string, number>
  // Quand les chiffres sont répartis : la valeur de chaque découpe demandée, dans l'ordre (« 25-34 », « female »).
  cles: string[]
}

// Les découpes que Rubis demande à Meta.
export type Decoupe = 'hourly_stats_aggregated_by_advertiser_time_zone' | 'age' | 'gender' | 'publisher_platform' | 'platform_position' | 'region' | 'country' | 'impression_device'

const CHAMPS = 'spend,impressions,reach,clicks,inline_link_clicks,actions,video_play_actions,video_thruplay_watched_actions,video_p25_watched_actions,video_p50_watched_actions,video_p75_watched_actions,video_p95_watched_actions,video_p100_watched_actions,video_avg_time_watched_actions'
const NOMS: Record<'ad' | 'adset' | 'campaign', string> = {
  ad: 'ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name',
  adset: 'adset_id,adset_name,campaign_id,campaign_name',
  campaign: 'campaign_id,campaign_name',
}
// Répartis, les chiffres se demandent sans couverture ni vidéo : Meta ne les compte pas heure par heure,
// et une couverture ne s'additionne ni d'un jour à l'autre ni d'un groupe à l'autre.
const CHAMPS_REPARTIS = 'spend,impressions,clicks,inline_link_clicks,actions'
// Si Meta refuse le champ « results » pour une sorte de demande, Rubis s'en passe pour cette sorte-là :
// le résultat se calcule alors depuis les actions.
const sansResultats = new Set<string>()

// Les chiffres d'un compte, au niveau demandé. « parJour » : une ligne par jour. Sans dates : depuis le début (ce que Meta garde).
// « decoupe » : une ligne par valeur (par heure, par âge et genre…).
export async function lireChiffresMeta(jeton: string, compte: string, o: { niveau: 'ad' | 'adset' | 'campaign'; depuis?: string; jusqua?: string; parJour?: boolean; decoupe?: Decoupe[] }): Promise<Chiffres[]> {
  const decoupe = o.decoupe ?? []
  const sorte = decoupe.join(',')
  const params = (resultats: boolean): Params => ({
    level: o.niveau,
    fields: `${NOMS[o.niveau]},${decoupe.length ? CHAMPS_REPARTIS : CHAMPS}${resultats ? ',results' : ''}`,
    breakdowns: sorte || undefined,
    time_increment: o.parJour ? 1 : undefined,
    time_range: o.depuis && o.jusqua ? JSON.stringify({ since: o.depuis, until: o.jusqua }) : undefined,
    date_preset: o.depuis && o.jusqua ? undefined : 'maximum',
    limit: 200,
  })
  let bruts: Brut[]
  try {
    bruts = await toutMeta<Brut>(`act_${compte}/insights`, params(!sansResultats.has(sorte)), jeton, 60000, 45000)
  } catch (e) {
    if (sansResultats.has(sorte) || !(e instanceof ErreurMeta) || e.code !== 100) throw e
    bruts = await toutMeta<Brut>(`act_${compte}/insights`, params(false), jeton, 60000, 45000)
    sansResultats.add(sorte)
  }
  return bruts.map((l) => {
    const actions = carteActions(l.actions)
    const duree = actionsDe(l.video_avg_time_watched_actions)[0]?.value
    return {
      ad_id: numero(l.ad_id),
      adset_id: numero(l.adset_id),
      campagne_id: numero(l.campaign_id),
      ad_nom: mot(l.ad_name, 300),
      adset_nom: mot(l.adset_name, 300),
      campagne_nom: mot(l.campaign_name, 300),
      debut: mot(l.date_start, 10),
      fin: mot(l.date_stop, 10),
      depense: nombre(l.spend),
      impressions: Math.round(nombre(l.impressions)),
      couverture: Math.round(nombre(l.reach)),
      clics: Math.round(nombre(l.clicks)),
      clics_lien: Math.round(nombre(l.inline_link_clicks)),
      ...resultatDe(l.results),
      lectures: Math.round(somme(l.video_play_actions)),
      // Les vues de 3 secondes sont une action comme une autre : « video_view ».
      vues_3s: Math.round(actions.video_view ?? 0),
      thruplays: Math.round(somme(l.video_thruplay_watched_actions)),
      p25: Math.round(somme(l.video_p25_watched_actions)),
      p50: Math.round(somme(l.video_p50_watched_actions)),
      p75: Math.round(somme(l.video_p75_watched_actions)),
      p95: Math.round(somme(l.video_p95_watched_actions)),
      p100: Math.round(somme(l.video_p100_watched_actions)),
      temps_moyen: duree === undefined ? null : nombre(duree),
      actions,
      cles: decoupe.map((d) => mot(l[d], 120)),
    }
  })
}

// ---------- Le journal des modifications ----------

export type Modification = { quand: string; type: string; objet_id: string; libelle: string; qui: string; objet_nom: string; objet_type: string; details: object }

// Ce qui a été modifié dans un compte entre deux jours (compris) : par qui, quand, sur quoi, avec l'ancienne et la nouvelle valeur
// quand Meta les donne. Les bornes partent en secondes ; un jour de marge de chaque côté ne coûte rien, une ligne déjà connue se réécrit.
export async function lireJournalMeta(jeton: string, compte: string, depuis: string, jusqua: string): Promise<Modification[]> {
  const champs = 'event_time,event_type,translated_event_type,actor_name,object_id,object_name,object_type,extra_data'
  const seconde = (jour: string, decalage: number) => Math.floor(new Date(`${jour}T00:00:00Z`).getTime() / 1000) + decalage * 86400
  const bruts = await toutMeta<Brut>(`act_${compte}/activities`, { fields: champs, since: seconde(depuis, -1), until: seconde(jusqua, 2), locale: 'fr_FR', limit: 200 }, jeton, 20000, 40000)
  const lignes: Modification[] = []
  for (const b of bruts) {
    const quand = instant(b.event_time)
    if (!quand || !b.event_type) continue
    let details: object = {}
    if (typeof b.extra_data === 'string' && b.extra_data) {
      try {
        const lu: unknown = JSON.parse(b.extra_data)
        details = lu && typeof lu === 'object' ? lu : { valeur: lu }
      } catch {
        details = { texte: b.extra_data.slice(0, 2000) }
      }
    } else if (b.extra_data && typeof b.extra_data === 'object') details = b.extra_data
    lignes.push({ quand, type: mot(b.event_type, 120), objet_id: mot(b.object_id, 40), libelle: mot(b.translated_event_type, 300), qui: mot(b.actor_name, 200), objet_nom: mot(b.object_name, 300), objet_type: mot(b.object_type, 60), details })
  }
  return lignes
}

// Le budget par jour minimum d'un compte pub, dans sa devise (Meta le donne en centimes). Null si Meta ne le dit pas.
// Gardé 30 minutes en mémoire : il ne bouge presque jamais, et chaque lecture chez Meta coûte du temps.
const minimums = new Map<string, { v: number | null; le: number }>()
export async function minimumJourMeta(jeton: string, compte: string): Promise<number | null> {
  const garde = minimums.get(compte)
  if (garde && Date.now() - garde.le < 30 * 60_000) return garde.v
  try {
    const r = await appelerMeta<{ min_daily_budget?: number | string }>(`act_${compte}`, { fields: 'min_daily_budget' }, { jeton, attente: 10000 })
    const n = Number(r.min_daily_budget)
    const v = Number.isFinite(n) && n > 0 ? n / 100 : null
    minimums.set(compte, { v, le: Date.now() })
    return v
  } catch {
    return null
  }
}

// La couverture sans doublon de campagnes d'un même compte, sur leur période (« du », « au »), et leurs impressions : ce que
// donne la ligne du bas du Gestionnaire de publicités (un compte touché par plusieurs campagnes n'y compte qu'une fois).
// Demandée au niveau du compte, filtrée sur ces campagnes ; à défaut, au niveau des campagnes avec le résumé de Meta.
// Rien de lisible : une erreur qui dit pourquoi.
export async function lireCouvertureEnsembleMeta(jeton: string, compte: string, campagnes: string[], du: string, au: string): Promise<{ couverture: number; impressions: number }> {
  type Ligne = { reach?: string; impressions?: string }
  const commun = { fields: 'reach,impressions', filtering: JSON.stringify([{ field: 'campaign.id', operator: 'IN', value: campagnes }]), time_range: JSON.stringify({ since: du, until: au }) }
  const lire = (l: Ligne | undefined) => (l && nombre(l.reach) > 0 ? { couverture: Math.round(nombre(l.reach)), impressions: Math.round(nombre(l.impressions)) } : null)
  let premier = 'vide'
  try {
    const r = await appelerMeta<{ data?: Ligne[] }>(`act_${compte}/insights`, { ...commun, level: 'account' }, { jeton })
    const lu = lire(r.data?.[0])
    if (lu) return lu
    premier = `vide (${r.data?.length ?? 0} ligne)`
  } catch (e) {
    if (e instanceof ErreurMeta && (e.genre === 'jeton' || e.genre === 'limite')) throw e
    premier = e instanceof Error ? e.message : 'erreur'
  }
  const r = await appelerMeta<{ summary?: Ligne }>(`act_${compte}/insights`, { ...commun, level: 'campaign', default_summary: true, limit: 1 }, { jeton })
  const lu = lire(r.summary)
  if (!lu) throw new ErreurMeta(`Couverture illisible (compte : ${premier} ; résumé : ${r.summary ? 'sans couverture' : 'absent'})`, 0, 0, 'autre')
  return lu
}
