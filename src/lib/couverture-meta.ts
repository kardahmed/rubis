import { cacheLife } from 'next/cache'
import type { Ensemble } from './colonnes-client'
import { jetonMeta } from './donnees-meta'
import { lireCouvertureEnsembleMeta } from './meta-api'
import { adminClient, adminPret } from './supabase/admin'

const EST_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EST_META = /^[0-9]{1,32}$/

// La ligne de total d'un tableau de campagnes (17/12/2026, comme la ligne du bas de Meta) : la couverture sans doublon de
// ses campagnes Meta, lue chez Meta avec le jeton de l'agence. Rien si elles sont sur plusieurs comptes pub (Meta ne
// dédoublonne pas d'un compte à l'autre) ou chez plusieurs agences, ni si Meta ne répond pas. Gardée une heure ; un échec,
// quelques minutes. « ids » : les campagnes du tableau (celles du plan, ou celles de Meta rattachées sans bon de commande).
export async function couvertureDesCampagnes(ids: string[]): Promise<Ensemble | null> {
  'use cache'
  const rien = () => {
    cacheLife('minutes')
    return null
  }
  if (!adminPret()) return rien()
  const admin = adminClient()
  const plan = ids.filter((x) => EST_UUID.test(x))
  const metas = new Set(ids.filter((x) => EST_META.test(x)))
  if (plan.length) {
    const { data } = await admin.from('campagnes').select('meta_campagne_id, meta_publiee_le, meta_envoyee_le').in('id', plan)
    for (const k of (data ?? []) as { meta_campagne_id: string | null; meta_publiee_le: string | null; meta_envoyee_le: string | null }[])
      if (k.meta_campagne_id && (k.meta_publiee_le || !k.meta_envoyee_le)) metas.add(k.meta_campagne_id)
  }
  if (metas.size === 0) return rien()
  const { data: lues } = await admin.from('meta_campagnes').select('user_id, id, compte_id').in('id', [...metas])
  const lignes = (lues ?? []) as { user_id: string; id: string; compte_id: string }[]
  const proprios = new Set(lignes.map((l) => l.user_id))
  const comptes = new Set(lignes.map((l) => l.compte_id))
  if (lignes.length === 0 || proprios.size !== 1 || comptes.size !== 1) return rien()
  const jeton = await jetonMeta([...proprios][0])
  if (!jeton) return rien()
  try {
    const lu = await lireCouvertureEnsembleMeta(jeton, [...comptes][0].replace(/^act_/, ''), [...new Set(lignes.map((l) => l.id))])
    if (!lu) return rien()
    cacheLife('hours')
    return lu
  } catch {
    return rien()
  }
}
