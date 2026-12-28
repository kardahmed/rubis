import type { Ensemble } from './colonnes-client'
import { jetonMeta } from './donnees-meta'
import { plateformesDeLEspace, type MetaEspace } from './espace-ensembles'
import { lireCouvertureEnsembleMeta } from './meta-api'
import { adminPret } from './supabase/admin'
import { createClient } from './supabase/server'

const EST_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EST_META = /^[0-9]{1,32}$/

// Ce qui a déjà été lu, gardé en mémoire du serveur : une heure, un échec cinq minutes.
const memoire = new Map<string, { valeur: Ensemble | null; jusqua: number }>()

// La ligne de total d'un tableau de campagnes (17/12/2026, comme la ligne du bas de Meta) : la couverture sans doublon de
// ses campagnes Meta, lue chez Meta avec le jeton de l'agence. Rien si elles sont sur plusieurs comptes pub (Meta ne
// dédoublonne pas d'un compte à l'autre) ou chez plusieurs agences, ni si Meta ne répond pas. « ids » : les campagnes du
// tableau (celles du plan, ou celles de Meta rattachées sans bon de commande). À appeler au moment de la demande.
export async function couvertureDesCampagnes(ids: string[]): Promise<Ensemble | null> {
  const cle = [...new Set(ids)].sort().join(',')
  const deja = memoire.get(cle)
  if (deja && deja.jusqua > Date.now()) return deja.valeur
  const valeur = await lireCouverture(ids)
  memoire.set(cle, { valeur, jusqua: Date.now() + (valeur ? 3600_000 : 300_000) })
  if (memoire.size > 500) memoire.delete(memoire.keys().next().value as string)
  return valeur
}

async function lireCouverture(ids: string[]): Promise<Ensemble | null> {
  // Un échec se dit dans le journal du serveur, sans le jeton.
  const rien = (pourquoi: string) => {
    console.warn(`[couverture Meta] ${pourquoi} (${ids.length} campagnes)`)
    return null
  }
  if (!adminPret()) return rien('pas de client d’administration')
  const plan = ids.filter((x) => EST_UUID.test(x))
  const rattachees = ids.filter((x) => EST_META.test(x))
  // Depuis un espace (un client, une agence, un project manager), la session ne lit pas mes tables : le serveur lit les
  // campagnes Meta du plan et celles rattachées sans bon de commande que cette personne a le droit de voir (« Vos résultats »
  // en onglets, 24/12/2026 ; rapport de l'espace, 27/12/2026). Rien pour moi : ma session lit mes tables, ci-dessous. Sans
  // session (lien sans compte), rien ne se lit : « — ».
  const espace = await plateformesDeLEspace(plan, rattachees)
  let lignes: MetaEspace[]
  if (espace) lignes = espace.meta
  else {
    const db = await createClient()
    const metas = new Set(rattachees)
    if (plan.length) {
      const { data, error: e1 } = await db.from('campagnes').select('meta_campagne_id, meta_publiee_le, meta_envoyee_le').in('id', plan)
      if (e1) return rien(`lecture du plan : ${e1.message}`)
      for (const k of (data ?? []) as { meta_campagne_id: string | null; meta_publiee_le: string | null; meta_envoyee_le: string | null }[])
        if (k.meta_campagne_id && (k.meta_publiee_le || !k.meta_envoyee_le)) metas.add(k.meta_campagne_id)
    }
    if (metas.size === 0) return rien('aucune campagne Meta')
    const { data: lues, error } = await db.from('meta_campagnes').select('user_id, id, compte_id, debut, fin').in('id', [...metas])
    if (error) return rien(`lecture des campagnes Meta : ${error.message}`)
    lignes = (lues ?? []) as MetaEspace[]
  }
  if (lignes.length === 0) return rien('aucune campagne Meta connue de Rubis')
  const proprios = new Set(lignes.map((l) => l.user_id))
  const comptes = new Set(lignes.map((l) => l.compte_id))
  if (proprios.size !== 1 || comptes.size !== 1) return rien(`${comptes.size} comptes pub, ${proprios.size} agences`)
  const jeton = await jetonMeta([...proprios][0])
  if (!jeton) return rien('pas de jeton Meta')
  // La période de Meta : du premier jour de la première campagne à aujourd'hui (ou au dernier jour de la dernière).
  const jour = new Date().toISOString().slice(0, 10)
  const debuts = lignes.map((l) => (l.debut ?? '').slice(0, 10)).filter(Boolean).sort()
  const fins = lignes.map((l) => (l.fin ?? '').slice(0, 10) || jour).sort()
  const du = debuts[0] ?? '2015-01-01'
  const au = [fins.at(-1) ?? jour, jour].sort()[0]
  try {
    return await lireCouvertureEnsembleMeta(jeton, [...comptes][0].replace(/^act_/, ''), [...new Set(lignes.map((l) => l.id))], du, au < du ? jour : au)
  } catch (e) {
    return rien(e instanceof Error ? e.message : 'Meta ne répond pas')
  }
}
