import { versVideos, type Video } from './missions'
import { adminClient, adminPret } from './supabase/admin'

// Le lien du monteur (proposition validée le 31/12/2026) : la page Stratégie créatives d'un projet, sans compte. Il y voit
// les vidéos à monter et dépose la vidéo finale de chacune, rangée dans le Drive du projet (dossier Vidéos) : c'est elle
// que Rubis publie. Tout se lit ici avec la clé secrète du serveur, d'après le lien. Jamais le brief, la stratégie, les
// notes ni les tâches de la page.
// Ce fichier ne s'importe que depuis une action serveur, une route ou une page du serveur.

export type PageMonteur = {
  page: { id: string; user_id: string; videos: Video[] }
  mission: { id: string; nom: string; client_id: string }
  client: string
}

// La page Stratégie créatives de ce lien, avec son projet. Rien si le lien n'existe plus ou si la page est annulée ou
// partie ailleurs.
export async function videosPartagees(jeton: unknown): Promise<PageMonteur | null> {
  if (!adminPret() || typeof jeton !== 'string' || !/^[A-Za-z0-9_-]{20,64}$/.test(jeton)) return null
  const admin = adminClient()
  const { data: p } = await admin.from('mission_pages').select('id, mission_id, user_id, genre, suivi, videos').eq('partage', jeton).maybeSingle()
  const page = p as { id: string; mission_id: string; user_id: string; genre: string; suivi: string | null; videos: unknown } | null
  if (!page || page.genre !== 'creatives' || page.suivi) return null
  const { data: m } = await admin.from('missions').select('id, nom, client_id, user_id, clients(nom)').eq('id', page.mission_id).maybeSingle()
  const mission = m as { id: string; nom: string; client_id: string; user_id: string; clients: { nom: string } | { nom: string }[] | null } | null
  if (!mission || mission.user_id !== page.user_id) return null
  const client = Array.isArray(mission.clients) ? (mission.clients[0]?.nom ?? '') : (mission.clients?.nom ?? '')
  return { page: { id: page.id, user_id: page.user_id, videos: versVideos(page.videos) }, mission: { id: mission.id, nom: mission.nom, client_id: mission.client_id }, client }
}

// Une vidéo qui prend encore sa vidéo finale : ni annulée, ni partie dans un autre projet, ni déjà publiée.
export const livrable = (v: Video | undefined): v is Video => Boolean(v && !v.suivi && v.statut !== 'publiee')
