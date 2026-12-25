import { adminClient } from './supabase/admin'
import { appelerTiktok, ErreurTiktok } from './tiktok-api'
import { lireEtatSurTiktok, type ObjetSurTiktok } from './tiktok-envoi'

// Allumer ou mettre en pause un ad set ou une pub depuis Media buying, onglet TikTok (lot D, maquette validée le 24/12/2026),
// comme Meta : Rubis envoie l'ordre à TikTok, puis RELIT TikTok. C'est la relecture qui fait foi, jamais l'ordre envoyé.

export type NiveauTiktok = 'adgroup' | 'ad'
export const TABLE_TIKTOK: Record<NiveauTiktok, 'tiktok_adgroups' | 'tiktok_ads'> = { adgroup: 'tiktok_adgroups', ad: 'tiktok_ads' }
// L'objet, sa campagne, et pour une pub son ad set ; « tous » : tout ce que la campagne a chez TikTok, pour ranger la liste.
export type EtatTiktok = { objet: ObjetSurTiktok; campagne: ObjetSurTiktok; adgroup: ObjetSurTiktok | null; tous: { adgroups: ObjetSurTiktok[]; ads: ObjetSurTiktok[] } }

export const supprimeChezTiktok = (o: { etat: string; statut: string }) => o.etat === 'DELETE' || o.statut.toUpperCase().includes('DELETE')

// Ce que TikTok dit à l'instant de l'objet, de sa campagne et de son ad set. Rien si TikTok ne le connaît plus.
export async function etatChezTiktok(jeton: string, compte: string, niveau: NiveauTiktok, id: string, campagne: string): Promise<EtatTiktok | null> {
  const e = await lireEtatSurTiktok(jeton, compte, campagne)
  const objet = (niveau === 'adgroup' ? e.adgroups : e.ads).find((x) => x.id === id)
  if (!objet) return null
  const adgroup = niveau === 'ad' ? (e.adgroups.find((g) => g.id === objet.adgroup) ?? null) : null
  return { objet, campagne: e.campagne, adgroup, tous: { adgroups: e.adgroups, ads: e.ads } }
}

const ORDRE: Record<NiveauTiktok, [string, string]> = { adgroup: ['/adgroup/status/update/', 'adgroup_ids'], ad: ['/ad/status/update/', 'ad_ids'] }

// L'ordre, puis la relecture. TikTok peut mettre un instant à rendre le nouvel état : relu deux fois au plus.
export async function basculerChezTiktok(jeton: string, compte: string, niveau: NiveauTiktok, id: string, campagne: string, vers: 'ENABLE' | 'DISABLE'): Promise<EtatTiktok> {
  const [chemin, champ] = ORDRE[niveau]
  await appelerTiktok(chemin, { advertiser_id: compte, [champ]: [id], operation_status: vers }, jeton, 'POST')
  let lu: EtatTiktok | null = null
  for (let essai = 0; essai < 2; essai++) {
    if (essai) await new Promise((ok) => setTimeout(ok, 1500))
    lu = await etatChezTiktok(jeton, compte, niveau, id, campagne)
    if (lu?.objet.etat === vers) return lu
  }
  if (lu) return lu
  throw new ErreurTiktok(niveau === 'ad' ? 'TikTok ne trouve plus cette pub' : 'TikTok ne trouve plus cet ad set', 0, 'autre')
}

// Range dans Rubis ce que TikTok vient de dire de la campagne, de ses ad sets et de ses pubs, pour que la liste soit juste
// tout de suite (sans attendre la lecture de l'heure) : un ad set éteint change aussi l'état de ses pubs.
export async function rangerEtatTiktok(moi: string, lu: EtatTiktok) {
  const admin = adminClient()
  const ranger = (table: 'tiktok_campagnes' | 'tiktok_adgroups' | 'tiktok_ads', o: ObjetSurTiktok) =>
    o.etat ? admin.from(table).update({ etat: o.etat, statut: o.statut }).eq('user_id', moi).eq('id', o.id) : null
  await ranger('tiktok_campagnes', lu.campagne)
  const tous = [...lu.tous.adgroups.map((o) => ['tiktok_adgroups', o] as const), ...lu.tous.ads.map((o) => ['tiktok_ads', o] as const)]
  for (let i = 0; i < tous.length; i += 20) await Promise.all(tous.slice(i, i + 20).map(([t, o]) => ranger(t, o)))
}
