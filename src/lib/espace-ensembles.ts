import { cache } from 'react'
import { adminClient, adminPret } from './supabase/admin'
import { utilisateur } from './supabase/server'

// Depuis l'espace d'un client, sa session ne lit pas mes tables (« Vos résultats » en onglets, maquette validée le
// 24/12/2026) : le serveur (clé secrète) lit les campagnes Meta et TikTok de son groupe, parmi celles demandées (fonction
// espace_ensembles_de, migration 20261224020000), pour lire chez Meta et chez TikTok leurs personnes touchées sans doublon.
// Rien pour moi : ma session lit mes tables. Rien sans session (lien sans compte).
export type MetaEspace = { user_id: string; id: string; compte_id: string; debut: string | null; fin: string | null }
export type TiktokEspace = { user_id: string; id: string; compte_id: string }
export type PlateformesEspace = { meta: MetaEspace[]; tiktok: TiktokEspace[]; tiktok_du: string | null; tiktok_au: string | null }

// Une seule lecture par demande, que la couverture de Meta et celle de TikTok se partagent.
const lire = cache(async (cle: string): Promise<PlateformesEspace | null> => {
  if (!adminPret()) return null
  const { supabase, id } = await utilisateur()
  if (!id) return null
  const { data } = await supabase.auth.getClaims()
  if ((data?.claims?.app_metadata as { rubis?: string } | undefined)?.rubis !== 'client') return null
  const admin = adminClient()
  const { data: e } = await admin.from('espaces').select('client_id').eq('user_id', id).maybeSingle()
  const client = (e as { client_id: string } | null)?.client_id
  if (!client) return null
  const { data: p, error } = await admin.rpc('espace_ensembles_de', { p_client: client, p_campagnes: cle.split(',') })
  if (error) {
    console.warn(`[espace] campagnes Meta et TikTok du groupe : ${error.message}`)
    return null
  }
  const x = (p ?? {}) as Partial<PlateformesEspace>
  return { meta: x.meta ?? [], tiktok: x.tiktok ?? [], tiktok_du: x.tiktok_du ?? null, tiktok_au: x.tiktok_au ?? null }
})

export async function plateformesDeLEspace(plan: string[]): Promise<PlateformesEspace | null> {
  const ids = [...new Set(plan)].sort()
  return ids.length ? lire(ids.join(',')) : null
}
