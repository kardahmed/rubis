import { aujourdhui, jourDe } from './calculs'
import { lireConnexionMeta } from './donnees-meta'
import type { MissionComplete } from './donnees-missions'
import { PERMIS_PUBLIER, type ContenuEnvoi, type ContexteEnvoi, type PageEnvoi } from './envoi-publications'
import { createClient } from './supabase/server'

// L'envoi automatique des publications (maquette validée le 31/12/2026), côté base : ce que la fenêtre d'une publication
// doit savoir pour vérifier un envoi. Tout se lit avec ma session : la base ne rend que mes lignes.

// Les pages Facebook d'où peut partir la publication d'un client : celles rattachées à lui, à une société de son groupe,
// ou à son agence (comme pour l'envoi d'une campagne).
export async function pagesDuClient(clientId: string): Promise<PageEnvoi[]> {
  const supabase = await createClient()
  const { data: c } = await supabase.from('clients').select('id,groupe_id,agence_id').eq('id', clientId).maybeSingle()
  const client = c as { id: string; groupe_id: string | null; agence_id: string | null } | null
  if (!client) return []
  const ids = new Set<string>([client.id])
  if (client.agence_id) ids.add(client.agence_id)
  if (client.groupe_id) {
    const { data: g } = await supabase.from('clients').select('id').eq('groupe_id', client.groupe_id)
    for (const x of (g ?? []) as { id: string }[]) ids.add(x.id)
  }
  const { data } = await supabase.from('meta_pages').select('id,nom,instagram').eq('donnee', true).in('client_id', [...ids]).order('nom')
  return ((data ?? []) as PageEnvoi[]).map((p) => ({ id: String(p.id), nom: p.nom ?? '', instagram: p.instagram ?? '' }))
}

// Ce que Meta permet aujourd'hui : connecté, jusqu'à quand, et « Publier » accordé pour Facebook et pour Instagram.
export async function metaPourPublier(): Promise<ContexteEnvoi['meta']> {
  const connexion = await lireConnexionMeta().catch(() => null)
  if (!connexion) return { connecte: false, fin: null, facebook: false, instagram: false }
  const a = (noms: string[]) => noms.every((n) => connexion.accordees.includes(n))
  return { connecte: true, fin: connexion.expire_le ? jourDe(connexion.expire_le) : null, facebook: a(PERMIS_PUBLIER.facebook), instagram: a(PERMIS_PUBLIER.instagram) }
}

// Le contexte d'un projet. « fenetre » : l'adresse de la fenêtre d'une vidéo ou d'un visuel, pour y déposer ce qui manque.
export async function contexteEnvoi(m: MissionComplete, fenetre: (c: { genre: 'video' | 'visuel'; page: string; id: string }) => string): Promise<ContexteEnvoi> {
  const [meta, pages] = await Promise.all([metaPourPublier(), pagesDuClient(m.client_id)])
  const contenus: Record<string, ContenuEnvoi> = {}
  for (const p of m.pages) {
    if (p.suivi) continue
    if (p.genre === 'creatives') for (const v of p.videos) if (!v.suivi) contenus[`video:${p.id}:${v.id}`] = { genre: 'video', fichier: v.fichier, lien: fenetre({ genre: 'video', page: p.id, id: v.id }) }
    if (p.genre === 'design')
      for (const v of p.visuels) if (!v.suivi) contenus[`visuel:${p.id}:${v.id}`] = { genre: 'visuel', livre: v.statut === 'livre', fichiers: v.fichiers, lien: fenetre({ genre: 'visuel', page: p.id, id: v.id }) }
  }
  return { meta, pages, contenus, jour: aujourdhui() }
}
