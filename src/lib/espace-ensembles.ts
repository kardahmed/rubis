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

type Lu = { data: unknown; error: { code?: string; message: string } | null }
const vide = (d: unknown) => {
  const x = (d ?? {}) as Partial<PlateformesEspace>
  return !x.meta?.length && !x.tiktok?.length
}

// Une seule lecture par demande, que la couverture de Meta et celle de TikTok se partagent.
const lire = cache(async (cle: string): Promise<PlateformesEspace | null> => {
  if (!adminPret()) return null
  const { supabase, id } = await utilisateur()
  if (!id) return null
  const { data } = await supabase.auth.getClaims()
  if ((data?.claims?.app_metadata as { rubis?: string } | undefined)?.rubis !== 'client') return null
  const admin = adminClient()
  const campagnes = cle.split(',')
  const { data: e } = await admin.from('espaces').select('client_id').eq('user_id', id).maybeSingle()
  const client = (e as { client_id: string } | null)?.client_id
  // Un client : les campagnes de son groupe. Rien chez lui (une agence, son propriétaire ou un de ses project managers) :
  // celles des clients de l'agence auxquels il a droit (fonction espace_ensembles_agence, migration 20261228010000, 27/12/2026).
  let lu: Lu | null = client ? await admin.rpc('espace_ensembles_de', { p_client: client, p_campagnes: campagnes }) : null
  if (!lu || (!lu.error && vide(lu.data))) {
    const agence: Lu = await admin.rpc('espace_ensembles_agence', { p_user: id, p_campagnes: campagnes })
    // Tant que la base n'a pas la fonction de l'agence : ce que la première lecture a rendu.
    if (!agence.error || !lu) lu = agence
  }
  if (lu.error) {
    if (!/espace_ensembles_agence|PGRST202/.test(`${lu.error.code ?? ''} ${lu.error.message}`)) console.warn(`[espace] campagnes Meta et TikTok de l’espace : ${lu.error.message}`)
    return null
  }
  const x = (lu.data ?? {}) as Partial<PlateformesEspace>
  return { meta: x.meta ?? [], tiktok: x.tiktok ?? [], tiktok_du: x.tiktok_du ?? null, tiktok_au: x.tiktok_au ?? null }
})

export async function plateformesDeLEspace(plan: string[]): Promise<PlateformesEspace | null> {
  const ids = [...new Set(plan)].sort()
  return ids.length ? lire(ids.join(',')) : null
}
