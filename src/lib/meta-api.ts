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
type Options = { jeton?: string; methode?: 'GET' | 'POST' | 'DELETE'; attente?: number }

export async function appelerMeta<T>(chemin: string, params: Params = {}, o: Options = {}): Promise<T> {
  const url = new URL(chemin.startsWith('https://') ? chemin : `${BASE}/${chemin.replace(/^\/+/, '')}`)
  // Jamais ailleurs que chez Meta : une adresse de « page suivante » venue d'une réponse est vérifiée comme les autres.
  if (url.protocol !== 'https:' || url.hostname !== HOTE) throw new ErreurMeta('Adresse refusée', 0, 0, 'autre')
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') url.searchParams.set(k, String(v))
  if (o.jeton) {
    url.searchParams.set('access_token', o.jeton)
    url.searchParams.set('appsecret_proof', preuve(o.jeton))
  }
  let reponse: Response
  try {
    reponse = await fetch(url, { method: o.methode ?? 'GET', cache: 'no-store', signal: AbortSignal.timeout(o.attente ?? 25000) })
  } catch {
    throw new ErreurMeta('Meta ne répond pas', 0, 0, 'autre')
  }
  const corps = (await reponse.json().catch(() => null)) as { error?: { message?: unknown; code?: unknown; error_subcode?: unknown } } | null
  if (!reponse.ok || !corps || corps.error) {
    const e = corps?.error
    const code = Number(e?.code ?? 0) || 0
    throw new ErreurMeta(typeof e?.message === 'string' ? e.message.slice(0, 300) : `Réponse ${reponse.status}`, code, Number(e?.error_subcode ?? 0) || 0, genreDe(code))
  }
  return corps as T
}

type Feuille<T> = { data?: T[]; paging?: { cursors?: { after?: string }; next?: string } }

// Toutes les lignes d'une liste, page après page. « max » évite de tourner sans fin sur un très gros compte.
export async function toutMeta<T>(chemin: string, params: Params, jeton: string, max = 2000): Promise<T[]> {
  const lignes: T[] = []
  let apres: string | undefined
  for (let tour = 0; tour < 100; tour++) {
    const feuille = await appelerMeta<Feuille<T>>(chemin, { ...params, after: apres }, { jeton })
    lignes.push(...(feuille.data ?? []))
    apres = feuille.paging?.next ? feuille.paging.cursors?.after : undefined
    if (!apres || lignes.length >= max) break
  }
  return lignes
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

export type CompteLu = { id: string; nom: string; devise: string; fuseau: string; etat: number; bm_id: string; bm_nom: string }
type CompteBrut = { account_id?: string; name?: string; currency?: string; timezone_name?: string; account_status?: number; business?: { id?: string; name?: string } }

// Tous les comptes pub auxquels le profil a accès. Le BM de chaque compte ne vient que si Meta veut bien le donner.
export async function lireComptesMeta(jeton: string): Promise<CompteLu[]> {
  const champs = 'account_id,name,currency,timezone_name,account_status'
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
    }))
}

export type PageLue = { id: string; nom: string; categorie: string }

// Toutes les pages que le profil gère.
export async function lirePagesMeta(jeton: string): Promise<PageLue[]> {
  const brutes = await toutMeta<{ id?: string; name?: string; category?: string }>('me/accounts', { fields: 'id,name,category', limit: 100 }, jeton)
  return brutes
    .filter((p) => /^\d{1,32}$/.test(String(p.id ?? '')))
    .map((p) => ({ id: String(p.id), nom: String(p.name ?? '').slice(0, 200), categorie: String(p.category ?? '').slice(0, 120) }))
}

// Retire à Rubis tout ce que le profil lui avait accordé : chez Meta, l'application n'a plus accès à rien.
export async function retirerAcces(jeton: string) {
  await appelerMeta<{ success?: boolean }>('me/permissions', {}, { jeton, methode: 'DELETE' })
}
