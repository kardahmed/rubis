import { appelerMeta, toutMeta } from './meta-api'
import { adminClient } from './supabase/admin'

// Allumer ou mettre en pause un ad set ou une pub depuis Media buying (16/12/2026, demandé par Ahmad : « je veux désactiver
// cette ad, et je ne sais pas si elle va vraiment être désactivée dans Meta »).
// La règle : Rubis envoie l'ordre à Meta, puis RELIT Meta. C'est la relecture qui fait foi, jamais l'ordre envoyé.

export type NiveauPilote = 'adset' | 'ad'
export type EtatMeta = { nom: string; statut: string; etat: string }
export const TABLE_PILOTE: Record<NiveauPilote, 'meta_adsets' | 'meta_ads'> = { adset: 'meta_adsets', ad: 'meta_ads' }

// Ce que Meta dit de l'objet à l'instant : son interrupteur (« statut ») et s'il diffuse vraiment (« etat »).
export async function etatChezMeta(jeton: string, id: string): Promise<EtatMeta> {
  const v = await appelerMeta<{ name?: string; status?: string; effective_status?: string }>(id, { fields: 'name,status,effective_status' }, { jeton })
  return { nom: typeof v.name === 'string' ? v.name : '', statut: typeof v.status === 'string' ? v.status : '', etat: typeof v.effective_status === 'string' ? v.effective_status : '' }
}

// L'ordre, puis la relecture.
export async function basculerChezMeta(jeton: string, id: string, vers: 'PAUSED' | 'ACTIVE'): Promise<EtatMeta> {
  await appelerMeta(id, { status: vers }, { jeton, methode: 'POST' })
  return etatChezMeta(jeton, id)
}

// Range dans Rubis ce que Meta vient de dire, pour que la liste soit juste tout de suite (sans attendre la lecture de l'heure).
// Un ad set qui change entraîne ses pubs : leur état est relu chez Meta, pas deviné.
export async function rangerEtat(moi: string, niveau: NiveauPilote, id: string, lu: EtatMeta, jeton: string) {
  const admin = adminClient()
  if (lu.statut && lu.etat) await admin.from(TABLE_PILOTE[niveau]).update({ statut: lu.statut, etat: lu.etat }).eq('user_id', moi).eq('id', id)
  if (niveau !== 'adset') return
  const pubs = await toutMeta<{ id?: string; status?: string; effective_status?: string }>(`${id}/ads`, { fields: 'id,status,effective_status', limit: 200 }, jeton, 1000).catch(() => [])
  for (let i = 0; i < pubs.length; i += 20)
    await Promise.all(
      pubs.slice(i, i + 20).map((p) =>
        typeof p.id === 'string' && /^\d{1,32}$/.test(p.id) && typeof p.status === 'string' && typeof p.effective_status === 'string'
          ? admin.from('meta_ads').update({ statut: p.status, etat: p.effective_status }).eq('user_id', moi).eq('id', p.id)
          : null,
      ),
    )
}
