import { chiffrerGoogle, dechiffrerGoogle, identifiantGoogle, secretGoogle } from './google-cle'
import { adminClient } from './supabase/admin'

// Les appels de Rubis à Google : le jeton, puis le Drive. Ce fichier ne s'importe que côté serveur.

export class ErreurGoogle extends Error {
  constructor(
    message: string,
    public statut = 0,
    public genre: 'reconnecter' | 'introuvable' | 'refus' | 'autre' = 'autre',
    // La raison donnée par Google (ex. « invalidSharingRequest »), pour savoir pourquoi un partage n'a pas abouti.
    public raison = '',
  ) {
    super(message)
  }
}

const DRIVE = 'https://www.googleapis.com/drive/v3'
const ENVOI = 'https://www.googleapis.com/upload/drive/v3'
export const DOSSIER = 'application/vnd.google-apps.folder'

// ---------- Jeton ----------

export async function echangerCodeGoogle(code: string, retour: string) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: identifiantGoogle(), client_secret: secretGoogle(), redirect_uri: retour, grant_type: 'authorization_code' }),
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  })
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string }
  if (!r.ok || !j.access_token) throw new ErreurGoogle(j.error_description || j.error || `Google a répondu ${r.status}`, r.status, /invalid_client/.test(j.error ?? '') ? 'refus' : 'autre')
  return { acces: j.access_token, durable: j.refresh_token ?? '', dure: j.expires_in ?? 3600, portees: (j.scope ?? '').split(' ') }
}

export async function profilGoogle(acces: string) {
  const r = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${acces}` }, cache: 'no-store', signal: AbortSignal.timeout(15000) })
  const j = (await r.json().catch(() => ({}))) as { email?: string; name?: string }
  return { email: j.email ?? '', nom: j.name ?? '' }
}

export async function enregistrerJetonGoogle(proprio: string, durable: string) {
  const { error } = await adminClient().from('google_jetons').upsert({ user_id: proprio, jeton: chiffrerGoogle(durable), cree_le: new Date().toISOString() }, { onConflict: 'user_id' })
  if (error) throw new Error(`Enregistrement du jeton Google : ${error.message}`)
}

// Le jeton d'accès (une heure) se garde en mémoire, et se renouvelle avec le jeton durable.
const memoire = new Map<string, { jeton: string; jusqua: number }>()

export async function jetonDrive(proprio: string): Promise<string> {
  const garde = memoire.get(proprio)
  if (garde && garde.jusqua > Date.now() + 60000) return garde.jeton
  const { data } = await adminClient().from('google_jetons').select('jeton').eq('user_id', proprio).maybeSingle()
  const durable = data ? dechiffrerGoogle(String((data as { jeton: string }).jeton)) : null
  if (!durable) throw new ErreurGoogle('Google Drive n’est pas connecté.', 0, 'reconnecter')
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: identifiantGoogle(), client_secret: secretGoogle(), refresh_token: durable, grant_type: 'refresh_token' }),
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  })
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string }
  if (!r.ok || !j.access_token) {
    memoire.delete(proprio)
    if (j.error === 'invalid_grant') throw new ErreurGoogle('Google a fermé la connexion : reconnecte Google Drive.', r.status, 'reconnecter')
    throw new ErreurGoogle(`Google ne répond pas (${r.status}).`, r.status)
  }
  memoire.set(proprio, { jeton: j.access_token, jusqua: Date.now() + (j.expires_in ?? 3600) * 1000 })
  return j.access_token
}

export const oublierJeton = (proprio: string) => memoire.delete(proprio)

// ---------- Drive ----------

async function appel<T>(proprio: string, adresse: string, init: RequestInit = {}, attente = 30000): Promise<T> {
  const jeton = await jetonDrive(proprio)
  const r = await fetch(adresse, { ...init, headers: { Authorization: `Bearer ${jeton}`, ...(init.headers ?? {}) }, cache: 'no-store', signal: AbortSignal.timeout(attente) })
  if (r.status === 204) return {} as T
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string; errors?: { reason?: string }[] } }
  if (!r.ok) {
    if (r.status === 401) memoire.delete(proprio)
    const message = j.error?.message ?? `Drive a répondu ${r.status}`
    const raison = String(j.error?.errors?.[0]?.reason ?? '').slice(0, 60)
    throw new ErreurGoogle(message, r.status, r.status === 404 ? 'introuvable' : r.status === 401 ? 'reconnecter' : r.status === 403 ? 'refus' : 'autre', raison)
  }
  return j
}

export type InfosDrive = {
  id: string
  name: string
  mimeType: string
  parents?: string[]
  size?: string
  trashed?: boolean
  thumbnailLink?: string
  webViewLink?: string
  // La marque que Rubis pose sur ses dossiers (le projet, et Design), pour les retrouver même renommés.
  appProperties?: Record<string, string>
}
const CHAMPS = 'id,name,mimeType,parents,size,trashed,thumbnailLink,webViewLink,appProperties'

export const infosDrive = (proprio: string, id: string) =>
  appel<InfosDrive>(proprio, `${DRIVE}/files/${encodeURIComponent(id)}?fields=${CHAMPS}&supportsAllDrives=true`)

// Le contenu d'un dossier (sans la corbeille), 200 éléments au plus.
export async function enfantsDrive(proprio: string, dossier: string): Promise<InfosDrive[]> {
  const q = `'${dossier.replace(/[^A-Za-z0-9_-]/g, '')}' in parents and trashed = false`
  const p = new URLSearchParams({ q, fields: `files(${CHAMPS})`, pageSize: '200', orderBy: 'name', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true' })
  const r = await appel<{ files?: InfosDrive[] }>(proprio, `${DRIVE}/files?${p.toString()}`)
  return r.files ?? []
}

export const creerDossierDrive = (proprio: string, nom: string, parent: string | null, marque?: Record<string, string>) =>
  appel<InfosDrive>(proprio, `${DRIVE}/files?fields=${CHAMPS}&supportsAllDrives=true`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: nom.slice(0, 200) || 'Sans nom', mimeType: DOSSIER, ...(parent ? { parents: [parent] } : {}), ...(marque ? { appProperties: marque } : {}) }),
  })

// Le dossier portant cette marque dans un dossier (hors corbeille), s'il existe.
export async function chercherDossierDrive(proprio: string, parent: string, marque: Record<string, string>): Promise<string | null> {
  const propre = (x: string) => x.replace(/[^A-Za-z0-9_-]/g, '')
  const conditions = Object.entries(marque).map(([k, v]) => `appProperties has { key='${propre(k)}' and value='${propre(v)}' }`)
  const q = [`'${propre(parent)}' in parents`, `mimeType = '${DOSSIER}'`, 'trashed = false', ...conditions].join(' and ')
  const p = new URLSearchParams({ q, fields: 'files(id)', pageSize: '5', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true' })
  const res = await appel<{ files?: { id: string }[] }>(proprio, `${DRIVE}/files?${p.toString()}`)
  return res.files?.[0]?.id ?? null
}

// Partage avec une personne, en écriture : elle peut déposer et voir les fichiers. Google lui envoie un email.
export const partagerDrive = (proprio: string, id: string, email: string, message: string) =>
  appel<{ id: string }>(proprio, `${DRIVE}/files/${encodeURIComponent(id)}/permissions?sendNotificationEmail=true&supportsAllDrives=true&emailMessage=${encodeURIComponent(message)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'user', role: 'writer', emailAddress: email }),
  })

// Met un fichier à la corbeille de Drive (il se récupère pendant 30 jours).
export const corbeilleDrive = (proprio: string, id: string) =>
  appel<InfosDrive>(proprio, `${DRIVE}/files/${encodeURIComponent(id)}?supportsAllDrives=true`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true }),
  })

// Ouvre un envoi « en reprise » : le navigateur envoie ensuite le fichier directement à Google, à cette adresse.
// L'en-tête Origin est celui du site : Google accepte alors l'envoi depuis le navigateur.
export async function sessionEnvoiDrive(proprio: string, f: { nom: string; type: string; taille: number; dossier: string }, origine: string) {
  const jeton = await jetonDrive(proprio)
  const r = await fetch(`${ENVOI}/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,mimeType`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${jeton}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': f.type,
      'X-Upload-Content-Length': String(f.taille),
      Origin: origine,
    },
    body: JSON.stringify({ name: f.nom.slice(0, 200), parents: [f.dossier] }),
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  })
  const adresse = r.headers.get('location')
  if (!r.ok || !adresse) throw new ErreurGoogle(`Drive refuse l’envoi (${r.status}).`, r.status)
  return adresse
}

// Le fichier lui-même. « plage » : une partie seulement (« bytes=0-1023 »).
export async function contenuDrive(proprio: string, id: string, plage?: string, attente = 120000) {
  const jeton = await jetonDrive(proprio)
  return fetch(`${DRIVE}/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`, {
    headers: { Authorization: `Bearer ${jeton}`, ...(plage ? { Range: plage } : {}) },
    cache: 'no-store',
    signal: AbortSignal.timeout(attente),
  })
}

// La vignette d'un fichier (l'adresse donnée par Drive ne s'ouvre qu'avec le jeton).
export async function vignetteDrive(proprio: string, id: string) {
  const f = await infosDrive(proprio, id)
  if (!f.thumbnailLink) return null
  const jeton = await jetonDrive(proprio)
  const adresse = f.thumbnailLink.replace(/=s\d+$/, '=s400')
  const r = await fetch(adresse, { headers: { Authorization: `Bearer ${jeton}` }, cache: 'no-store', signal: AbortSignal.timeout(20000) })
  return r.ok ? r : null
}

export const lienDossierDrive = (id: string) => `https://drive.google.com/drive/folders/${id}`
