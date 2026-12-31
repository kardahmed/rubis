import { ErreurMeta, appelerMeta, type Params } from './meta-api'

// Publier sur une page Facebook et sur son compte Instagram (envoi automatique, maquette validée le 31/12/2026).
// Chaque fonction fait un seul appel à Meta, d'après sa documentation (API Graph, pages et Instagram) : rien ici ne décide
// quand publier, ni ne garde quoi que ce soit ; le moteur (moteur-publications) enchaîne les étapes et note où il en est.
// Tout part avec le jeton de la page, tiré du jeton de la personne connectée. Ce fichier ne s'importe que côté serveur.

export type AccesPage = { page: string; jeton: string; instagram: string | null }

// Le jeton de la page et son compte Instagram professionnel.
export async function accesPage(jetonPerso: string, page: string): Promise<AccesPage> {
  const p = await appelerMeta<{ access_token?: string; instagram_business_account?: { id?: string } }>(page, { fields: 'access_token,instagram_business_account' }, { jeton: jetonPerso })
  if (!p.access_token) throw new ErreurMeta('le profil connecté ne peut pas publier sur cette page', 200, 0, 'droit')
  return { page, jeton: p.access_token, instagram: p.instagram_business_account?.id ?? null }
}

const lire = <T>(chemin: string, params: Params, a: AccesPage) => appelerMeta<T>(chemin, params, { jeton: a.jeton, attente: 30000 })
const poster = <T>(chemin: string, params: Params, a: AccesPage, o: { video?: boolean; attente?: number } = {}) =>
  appelerMeta<T>(chemin, params, { jeton: a.jeton, methode: 'POST', corps: true, attente: o.attente ?? 60000, video: o.video })

// La raison d'un refus, dite comme dans la fenêtre : « Meta a fermé la connexion », sinon ce que Meta répond.
export function raisonMeta(e: unknown): string {
  if (e instanceof ErreurMeta) {
    if (e.genre === 'jeton') return 'Meta a fermé la connexion'
    if (e.genre === 'limite') return 'Meta demande d’attendre : trop d’envois en peu de temps'
    if (e.code === 0) return 'Meta ne répond pas'
    return `Meta : ${e.message}`.slice(0, 300)
  }
  return (e instanceof Error ? e.message : 'erreur inconnue').replace(/[A-Za-z0-9_|-]{40,}/g, '…').slice(0, 300)
}
// Ce qui vaut un nouvel essai au passage suivant : Meta injoignable, une erreur passagère de son côté, ou sa limite.
export const passagere = (e: unknown) => e instanceof ErreurMeta && (e.code === 0 || e.code === 1 || e.code === 2 || e.genre === 'limite')

// ---------- Instagram ----------

// Un conteneur : le média et son texte, déposés chez Instagram avant d'être publiés. Rend son identifiant.
export async function igConteneur(a: AccesPage, params: Params): Promise<string> {
  const r = await poster<{ id?: string }>(`${a.instagram}/media`, params, a)
  if (!r.id) throw new ErreurMeta('Instagram n’a pas rendu de conteneur', 0, 0, 'autre')
  return r.id
}

// Où en est un conteneur : « FINISHED » (prêt), « IN_PROGRESS », « PUBLISHED », « ERROR », « EXPIRED ».
export async function igEtat(a: AccesPage, conteneur: string): Promise<{ code: string; detail: string }> {
  const r = await lire<{ status_code?: string; status?: string }>(conteneur, { fields: 'status_code,status' }, a)
  return { code: r.status_code ?? '', detail: (r.status ?? '').slice(0, 300) }
}

export async function igPublier(a: AccesPage, conteneur: string): Promise<string> {
  const r = await poster<{ id?: string }>(`${a.instagram}/media_publish`, { creation_id: conteneur }, a)
  if (!r.id) throw new ErreurMeta('Instagram n’a pas rendu la publication', 0, 0, 'autre')
  return r.id
}

export const igLien = async (a: AccesPage, media: string) => (await lire<{ permalink?: string }>(media, { fields: 'permalink' }, a).catch(() => ({ permalink: '' }))).permalink ?? ''

// Les dernières publications du compte : pour reconnaître un envoi dont la réponse s'est perdue.
export async function igRecentes(a: AccesPage): Promise<{ id: string; lien: string; le: number; texte: string }[]> {
  const r = await lire<{ data?: { id: string; permalink?: string; timestamp?: string; caption?: string }[] }>(`${a.instagram}/media`, { fields: 'id,permalink,timestamp,caption', limit: 10 }, a)
  return (r.data ?? []).map((m) => ({ id: m.id, lien: m.permalink ?? '', le: m.timestamp ? new Date(m.timestamp.replace(/([+-]\d{2})(\d{2})$/, '$1:$2')).getTime() : 0, texte: m.caption ?? '' }))
}

// ---------- Facebook ----------

// Une photo déposée sur la page sans être publiée : elle sert ensuite à un post ou à une story.
export async function fbPhoto(a: AccesPage, url: string): Promise<string> {
  const r = await poster<{ id?: string }>(`${a.page}/photos`, { url, published: 'false' }, a)
  if (!r.id) throw new ErreurMeta('Facebook n’a pas rendu la photo', 0, 0, 'autre')
  return r.id
}

// Le post : son texte et ses photos (une, ou plusieurs pour un carrousel).
export async function fbPost(a: AccesPage, texte: string, photos: string[]): Promise<string> {
  const r = await poster<{ id?: string }>(`${a.page}/feed`, { message: texte, attached_media: JSON.stringify(photos.map((id) => ({ media_fbid: id }))) }, a)
  if (!r.id) throw new ErreurMeta('Facebook n’a pas rendu le post', 0, 0, 'autre')
  return r.id
}

// Une vidéo publiée sur la page : Facebook vient la chercher à cette adresse, puis la publie.
export async function fbVideo(a: AccesPage, url: string, texte: string): Promise<string> {
  const r = await poster<{ id?: string }>(`${a.page}/videos`, { file_url: url, description: texte }, a, { video: true, attente: 120000 })
  if (!r.id) throw new ErreurMeta('Facebook n’a pas rendu la vidéo', 0, 0, 'autre')
  return r.id
}

// Un Reel ou une story vidéo se font en trois temps : ouvrir l'envoi, donner la vidéo, publier.
export async function fbOuvrir(a: AccesPage, quoi: 'video_reels' | 'video_stories'): Promise<{ video: string; adresse: string }> {
  const r = await poster<{ video_id?: string; upload_url?: string }>(`${a.page}/${quoi}`, { upload_phase: 'start' }, a)
  if (!r.video_id || !r.upload_url) throw new ErreurMeta('Facebook n’a pas ouvert l’envoi', 0, 0, 'autre')
  return { video: r.video_id, adresse: r.upload_url }
}

// Donner la vidéo : Facebook la télécharge lui-même à l'adresse indiquée. L'adresse d'envoi est toujours chez Facebook.
export async function fbDonner(a: AccesPage, adresse: string, url: string): Promise<void> {
  const u = new URL(adresse)
  if (u.protocol !== 'https:' || u.hostname !== 'rupload.facebook.com') throw new ErreurMeta('Adresse d’envoi refusée', 0, 0, 'autre')
  let reponse: Response
  try {
    reponse = await fetch(u, { method: 'POST', headers: { Authorization: `OAuth ${a.jeton}`, file_url: url }, cache: 'no-store', signal: AbortSignal.timeout(240000) })
  } catch {
    throw new ErreurMeta('Meta ne répond pas', 0, 0, 'autre')
  }
  const j = (await reponse.json().catch(() => null)) as { success?: boolean; debug_info?: { message?: string; type?: string; retriable?: boolean }; error?: { message?: string; code?: number } } | null
  if (reponse.ok && j?.success) return
  const message = j?.debug_info?.message ?? j?.error?.message ?? `Réponse ${reponse.status}`
  // « retriable » : Facebook dit lui-même que l'envoi peut être retenté.
  throw new ErreurMeta(String(message).slice(0, 400), j?.debug_info?.retriable ? 2 : Number(j?.error?.code ?? 100) || 100, 0, 'autre')
}

export type EtatVideo = { video: string; envoi: string; traitement: string; publication: string; erreur: string }
// Où en est une vidéo : envoyée, traitée, publiée ; et l'erreur de Facebook s'il y en a une.
export async function fbEtatVideo(a: AccesPage, video: string): Promise<EtatVideo> {
  type Phase = { status?: string; error?: { message?: string }; errors?: { message?: string }[] }
  const r = await lire<{ status?: { video_status?: string; uploading_phase?: Phase; processing_phase?: Phase; publishing_phase?: Phase & { publish_status?: string } } }>(video, { fields: 'status' }, a)
  const s = r.status ?? {}
  const erreur = [s.uploading_phase, s.processing_phase, s.publishing_phase].map((p) => p?.error?.message ?? p?.errors?.[0]?.message ?? '').find(Boolean) ?? ''
  return {
    video: s.video_status ?? '',
    envoi: s.uploading_phase?.status ?? '',
    traitement: s.processing_phase?.status ?? '',
    publication: s.publishing_phase?.publish_status === 'published' ? 'complete' : (s.publishing_phase?.status ?? ''),
    erreur: erreur.slice(0, 300),
  }
}

export async function fbFinirReel(a: AccesPage, video: string, texte: string): Promise<void> {
  const r = await poster<{ success?: boolean }>(`${a.page}/video_reels`, { video_id: video, upload_phase: 'finish', video_state: 'PUBLISHED', description: texte }, a)
  if (!r.success) throw new ErreurMeta('Facebook n’a pas publié le Reel', 0, 0, 'autre')
}

export async function fbFinirStory(a: AccesPage, video: string): Promise<string> {
  const r = await poster<{ success?: boolean; post_id?: string }>(`${a.page}/video_stories`, { video_id: video, upload_phase: 'finish' }, a)
  if (!r.success) throw new ErreurMeta('Facebook n’a pas publié la story', 0, 0, 'autre')
  return r.post_id ?? ''
}

export async function fbStoryPhoto(a: AccesPage, photo: string): Promise<string> {
  const r = await poster<{ success?: boolean; post_id?: string }>(`${a.page}/photo_stories`, { photo_id: photo }, a)
  if (!r.success) throw new ErreurMeta('Facebook n’a pas publié la story', 0, 0, 'autre')
  return r.post_id ?? ''
}

// Le lien d'un post ou d'une vidéo de la page (Facebook le rend parfois sans son début).
export async function fbLien(a: AccesPage, id: string): Promise<string> {
  const r = await lire<{ permalink_url?: string }>(id, { fields: 'permalink_url' }, a).catch(() => ({ permalink_url: '' }))
  const lien = r.permalink_url ?? ''
  return lien.startsWith('/') ? `https://www.facebook.com${lien}` : lien
}

// Les derniers posts de la page : pour reconnaître un envoi dont la réponse s'est perdue.
export async function fbRecents(a: AccesPage): Promise<{ id: string; le: number; texte: string }[]> {
  const r = await lire<{ data?: { id: string; created_time?: string; message?: string }[] }>(`${a.page}/published_posts`, { fields: 'id,created_time,message', limit: 10 }, a)
  return (r.data ?? []).map((p) => ({ id: p.id, le: p.created_time ? new Date(p.created_time.replace(/([+-]\d{2})(\d{2})$/, '$1:$2')).getTime() : 0, texte: p.message ?? '' }))
}

// Les dernières vidéos déposées sur la page, même encore en traitement : pour reconnaître une vidéo dont la réponse s'est perdue.
export async function fbVideosRecentes(a: AccesPage): Promise<{ id: string; le: number; texte: string; lien: string }[]> {
  const r = await lire<{ data?: { id: string; created_time?: string; description?: string; permalink_url?: string }[] }>(`${a.page}/videos`, { type: 'uploaded', fields: 'id,created_time,description,permalink_url', limit: 10 }, a)
  return (r.data ?? []).map((v) => ({
    id: v.id,
    le: v.created_time ? new Date(v.created_time.replace(/([+-]\d{2})(\d{2})$/, '$1:$2')).getTime() : 0,
    texte: v.description ?? '',
    lien: (v.permalink_url ?? '').startsWith('/') ? `https://www.facebook.com${v.permalink_url}` : (v.permalink_url ?? ''),
  }))
}

// Les stories en ligne de la page, avec la photo ou la vidéo de chacune.
export async function fbStories(a: AccesPage): Promise<{ post: string; media: string; lien: string }[]> {
  const r = await lire<{ data?: { post_id?: string; media_id?: string; url?: string }[] }>(`${a.page}/stories`, { limit: 20 }, a)
  return (r.data ?? []).map((s) => ({ post: s.post_id ?? '', media: s.media_id ?? '', lien: s.url ?? '' }))
}
