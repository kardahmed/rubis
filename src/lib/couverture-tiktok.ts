import type { Ensemble } from './colonnes-client'
import { jetonTiktok } from './donnees-tiktok'
import { plateformesDeLEspace, type TiktokEspace } from './espace-ensembles'
import { lireCouvertureEnsembleTiktok } from './tiktok-api'
import { adminPret } from './supabase/admin'
import { createClient } from './supabase/server'

const EST_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const UN_JOUR = 86_400_000

// Ce qui a déjà été lu, gardé en mémoire du serveur : une heure, un échec cinq minutes.
const memoire = new Map<string, { valeur: Ensemble | null; jusqua: number }>()

// La ligne de total d'un tableau de campagnes (maquette « cases TikTok remplies », 22/12/2026) : la couverture sans doublon
// de ses campagnes reliées à TikTok (« Comptes TikTok »), lue chez TikTok avec la connexion de l'agence, à côté de celle de
// Meta. Rien si elles sont sur plusieurs comptes pub ou chez plusieurs agences, s'il y en a plus de 100, ni si TikTok ne
// répond pas. « ids » : les campagnes du tableau. À appeler au moment de la demande.
export async function couvertureTiktokDesCampagnes(ids: string[]): Promise<Ensemble | null> {
  const plan = [...new Set(ids.filter((x) => EST_UUID.test(x)))].sort()
  if (plan.length === 0) return null
  const cle = plan.join(',')
  const deja = memoire.get(cle)
  if (deja && deja.jusqua > Date.now()) return deja.valeur
  const valeur = await lireCouverture(plan)
  memoire.set(cle, { valeur, jusqua: Date.now() + (valeur ? 3600_000 : 300_000) })
  if (memoire.size > 500) memoire.delete(memoire.keys().next().value as string)
  return valeur
}

async function lireCouverture(plan: string[]): Promise<Ensemble | null> {
  // Un échec se dit dans le journal du serveur, sans le jeton.
  const rien = (pourquoi: string) => {
    console.warn(`[couverture TikTok] ${pourquoi} (${plan.length} campagnes)`)
    return null
  }
  // Les campagnes se lisent avec la session (mes règles de lecture). Depuis l'espace d'un client, le serveur lit celles de son
  // groupe (« Vos résultats » en onglets, 24/12/2026). Sans session (lien sans compte), rien ne se lit : « — », comme pour Meta.
  const db = await createClient()
  const { data, error } = await db.from('campagnes').select('tiktok_campagne_id').in('id', plan).not('tiktok_campagne_id', 'is', null)
  let tiktoks = [...new Set(((data ?? []) as { tiktok_campagne_id: string }[]).map((k) => k.tiktok_campagne_id))]
  const espace = error || tiktoks.length === 0 ? await plateformesDeLEspace(plan) : null
  if (espace?.tiktok.length) tiktoks = [...new Set(espace.tiktok.map((t) => t.id))]
  else if (error) return rien(`lecture du plan : ${error.message}`)
  // Aucune campagne reliée à TikTok dans le tableau : rien à lire, rien à dire.
  if (tiktoks.length === 0) return null
  if (tiktoks.length > 100) return rien(`${tiktoks.length} campagnes TikTok, 100 au plus`)
  if (!adminPret()) return rien('pas de client d’administration')
  let lignes: TiktokEspace[]
  if (espace?.tiktok.length) lignes = espace.tiktok
  else {
    const { data: lues, error: e2 } = await db.from('tiktok_campagnes').select('user_id, id, compte_id').in('id', tiktoks)
    if (e2) return rien(`lecture des campagnes TikTok : ${e2.message}`)
    lignes = (lues ?? []) as TiktokEspace[]
  }
  if (lignes.length === 0) return rien(`${tiktoks.length} campagnes TikTok, aucune lue par Rubis`)
  const proprios = new Set(lignes.map((l) => l.user_id))
  const comptes = new Set(lignes.map((l) => l.compte_id))
  if (proprios.size !== 1 || comptes.size !== 1) return rien(`${comptes.size} comptes pub, ${proprios.size} agences`)
  const jeton = await jetonTiktok([...proprios][0])
  if (!jeton) return rien('pas de jeton TikTok')
  // Si TikTok ne rend pas la couverture depuis le début : la période où ces campagnes ont des chiffres dans Rubis.
  let du: string | null = null
  let au: string | null = null
  if (espace?.tiktok.length) {
    du = espace.tiktok_du
    au = espace.tiktok_au
  } else {
    const premier = await db.from('tiktok_jours').select('jour').in('campagne_id', tiktoks).order('jour', { ascending: true }).limit(1)
    const dernier = await db.from('tiktok_jours').select('jour').in('campagne_id', tiktoks).order('jour', { ascending: false }).limit(1)
    du = ((premier.data ?? [])[0] as { jour: string } | undefined)?.jour ?? null
    au = ((dernier.data ?? [])[0] as { jour: string } | undefined)?.jour ?? null
  }
  const periode = du && au && Date.parse(au) - Date.parse(du) < 365 * UN_JOUR
  try {
    return await lireCouvertureEnsembleTiktok(jeton, [...comptes][0], [...new Set(lignes.map((l) => l.id))], periode ? du : null, periode ? au : null)
  } catch (e) {
    return rien(e instanceof Error ? e.message : 'TikTok ne répond pas')
  }
}
