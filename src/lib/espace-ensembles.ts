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

// Une seule lecture par demande, que la couverture de Meta et celle de TikTok se partagent.
const lire = cache(async (cle: string): Promise<PlateformesEspace | null> => {
  if (!adminPret()) return null
  const { supabase, id } = await utilisateur()
  if (!id) return null
  const { data } = await supabase.auth.getClaims()
  if ((data?.claims?.app_metadata as { rubis?: string } | undefined)?.rubis !== 'client') return null
  const admin = adminClient()
  const [plan, metas] = cle.split('|').map((x) => (x ? x.split(',') : []))
  // Toute personne d'un espace : un client (son groupe), une agence ou un de ses project managers (leurs clients), avec les
  // campagnes de Meta rattachées sans bon de commande (fonction espace_ensembles, migration 20261228010000, 27/12/2026).
  let lu: Lu = await admin.rpc('espace_ensembles', { p_user: id, p_campagnes: plan, p_meta: metas })
  // Tant que la base n'a pas cette fonction : celle d'avant, pour un client et les campagnes de son plan.
  if (lu.error && /espace_ensembles|PGRST202/.test(`${lu.error.code ?? ''} ${lu.error.message}`)) {
    const { data: e } = await admin.from('espaces').select('client_id').eq('user_id', id).maybeSingle()
    const client = (e as { client_id: string } | null)?.client_id
    if (!client || plan.length === 0) return null
    lu = await admin.rpc('espace_ensembles_de', { p_client: client, p_campagnes: plan })
  }
  if (lu.error) {
    console.warn(`[espace] campagnes Meta et TikTok de l’espace : ${lu.error.message}`)
    return null
  }
  const x = (lu.data ?? {}) as Partial<PlateformesEspace>
  return { meta: x.meta ?? [], tiktok: x.tiktok ?? [], tiktok_du: x.tiktok_du ?? null, tiktok_au: x.tiktok_au ?? null }
})

// « plan » : les campagnes du plan (dans Rubis) ; « metas » : les campagnes de Meta rattachées sans bon de commande.
export async function plateformesDeLEspace(plan: string[], metas: string[] = []): Promise<PlateformesEspace | null> {
  const p = [...new Set(plan)].sort()
  const m = [...new Set(metas)].sort()
  return p.length || m.length ? lire(`${p.join(',')}|${m.join(',')}`) : null
}
