import { appelerMeta } from './meta-api'
import type { MediaMeta } from './types'

// La bibliothèque de Meta, comme « Sélectionner des vidéos / images » du gestionnaire de pubs :
// les médias du compte pub, les publications de la page Facebook, celles de son compte Instagram.
export type ElementBiblio = MediaMeta & { detail: string }

const court = (t: string | undefined, n = 90) => (t ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const jour = (iso: string | undefined) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '')

export async function mediasDuCompte(jeton: string, compte: string): Promise<ElementBiblio[]> {
  const [images, videos] = await Promise.all([
    appelerMeta<{ data?: { hash: string; name?: string; url?: string; permalink_url?: string; width?: number; height?: number; created_time?: string }[] }>(`act_${compte}/adimages`, { fields: 'hash,name,url,width,height,created_time', limit: '60' }, { jeton }),
    appelerMeta<{ data?: { id: string; title?: string; picture?: string; length?: number; created_time?: string }[] }>(`act_${compte}/advideos`, { fields: 'id,title,picture,length,created_time', limit: '60' }, { jeton }),
  ])
  const liste: (ElementBiblio & { le: string })[] = [
    ...(videos.data ?? []).map((v) => ({ genre: 'video' as const, id: v.id, apercu: v.picture ?? '', nom: court(v.title) || 'Vidéo', detail: `Vidéo${v.length ? `, ${Math.round(v.length)} s` : ''}`, le: v.created_time ?? '' })),
    ...(images.data ?? []).map((i) => ({ genre: 'image' as const, id: i.hash, apercu: i.url ?? '', nom: court(i.name) || 'Image', detail: i.width && i.height ? `${i.width} × ${i.height}` : 'Image', le: i.created_time ?? '' })),
  ]
  return liste.sort((a, b) => b.le.localeCompare(a.le)).map(({ le: _, ...e }) => e)
}

// Le jeton de la page : les publications d'une page se lisent avec lui.
async function jetonPage(jeton: string, page: string) {
  const p = await appelerMeta<{ access_token?: string; instagram_business_account?: { id: string } }>(page, { fields: 'access_token,instagram_business_account' }, { jeton })
  return { jetonPage: p.access_token ?? jeton, instagram: p.instagram_business_account?.id ?? null }
}

export async function publicationsDeLaPage(jeton: string, page: string): Promise<ElementBiblio[]> {
  const { jetonPage: jp } = await jetonPage(jeton, page)
  const r = await appelerMeta<{ data?: { id: string; message?: string; full_picture?: string; created_time?: string; status_type?: string }[] }>(
    `${page}/published_posts`,
    { fields: 'id,message,full_picture,created_time,status_type', limit: '40' },
    { jeton: jp },
  )
  return (r.data ?? []).map((p) => ({ genre: 'publication' as const, id: p.id, apercu: p.full_picture ?? '', nom: court(p.message) || 'Publication sans texte', detail: `Facebook, ${jour(p.created_time)}` }))
}

export async function publicationsInstagram(jeton: string, page: string): Promise<ElementBiblio[]> {
  const { jetonPage: jp, instagram } = await jetonPage(jeton, page)
  if (!instagram) throw new Error('Cette page n’est pas reliée à un compte Instagram professionnel.')
  const r = await appelerMeta<{ data?: { id: string; caption?: string; media_type?: string; media_url?: string; thumbnail_url?: string; timestamp?: string }[] }>(
    `${instagram}/media`,
    { fields: 'id,caption,media_type,media_url,thumbnail_url,timestamp', limit: '40' },
    { jeton: jp },
  )
  const types: Record<string, string> = { VIDEO: 'Reel ou vidéo', IMAGE: 'Image', CAROUSEL_ALBUM: 'Carrousel' }
  return (r.data ?? []).map((m) => ({ genre: 'instagram' as const, id: m.id, apercu: m.thumbnail_url ?? m.media_url ?? '', nom: court(m.caption) || 'Publication sans légende', detail: `Instagram, ${types[m.media_type ?? ''] ?? 'publication'}, ${jour(m.timestamp)}` }))
}

// Les formulaires instantanés actifs d'une page (pour l'objectif Prospects).
export async function formulairesDeLaPage(jeton: string, page: string): Promise<{ id: string; nom: string }[]> {
  const { jetonPage: jp } = await jetonPage(jeton, page)
  const r = await appelerMeta<{ data?: { id: string; name?: string; status?: string }[] }>(`${page}/leadgen_forms`, { fields: 'id,name,status', limit: '100' }, { jeton: jp })
  return (r.data ?? []).filter((f) => !f.status || f.status === 'ACTIVE').map((f) => ({ id: f.id, nom: f.name || f.id }))
}
