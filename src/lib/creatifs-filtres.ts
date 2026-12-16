import { lireCampagne } from './attribution-lot'
import { listerClients } from './donnees'
import { toutes } from './donnees-buying'
import type { CampagneMeta } from './donnees-campagnes-meta'
import { createClient } from './supabase/server'

// Créatifs, filtrage (demande d'Ahmad du 16/12/2026) : par client, par compte pub, par BM et par page.
// Le client d'une campagne : celui de son bon de commande, sinon celui que Rubis reconnaît à son nom ou à son tag Meta.
// Sa page : celle de ses pubs (lue avec leur apparence), sinon celle que visent ses ad sets.

export type Facette = { id: string; nom: string }
export type Reperage = { client: Facette | null; compte: Facette; bm: Facette | null; pages: Facette[] }
export const FILTRES = ['client', 'compte', 'bm', 'page'] as const
export type CleFiltre = (typeof FILTRES)[number]
// « - » : ce qui n'a pas de client reconnu, pas de BM, pas de page connue.
export const SANS = '-'

export async function repererCampagnes(metas: CampagneMeta[]): Promise<Map<string, Reperage>> {
  const supabase = await createClient()
  const [comptes, miennes, tags, clients, ads, adsets] = await Promise.all([
    supabase.from('meta_comptes').select('id,nom,bm_id,bm_nom').then((r) => (r.data ?? []) as { id: string; nom: string; bm_id: string; bm_nom: string }[]),
    supabase.from('meta_pages').select('id,nom').then((r) => (r.data ?? []) as Facette[]),
    toutes<{ id: string; etiquettes: unknown }>('Lecture des tags des campagnes', (de, a) => supabase.from('meta_campagnes').select('id,etiquettes').order('id').range(de, a)),
    listerClients(),
    // Tant que la base n'a pas les colonnes des pages, ou si la lecture échoue : pas de page par les pubs.
    toutes<{ campagne_id: string; page_id: string; page_nom: string }>('Lecture des pages des pubs', (de, a) => supabase.from('meta_ads').select('campagne_id,page_id,page_nom').neq('page_id', '').order('id').range(de, a)).catch(() => []),
    toutes<{ campagne_id: string; page: string | null }>('Lecture des pages des ad sets', (de, a) => supabase.from('meta_adsets').select('campagne_id,page:objet->>page_id').order('id').range(de, a)).catch(() => []),
  ])
  const compteDe = new Map(comptes.map((c) => [c.id, c]))
  const tagsDe = new Map(tags.map((c) => [c.id, Array.isArray(c.etiquettes) ? (c.etiquettes as unknown[]).filter((e): e is string => typeof e === 'string') : []]))
  const nomPage = new Map(miennes.map((p) => [p.id, p.nom]))
  for (const a of ads) if (a.page_nom && !nomPage.get(a.page_id)) nomPage.set(a.page_id, a.page_nom)
  const pagesDe = new Map<string, Set<string>>()
  const noter = (campagne: string, page: string | null) => {
    if (!page || !/^\d{1,32}$/.test(page)) return
    pagesDe.set(campagne, (pagesDe.get(campagne) ?? new Set()).add(page))
  }
  for (const a of ads) noter(a.campagne_id, a.page_id)
  // Les ad sets ne servent qu'aux campagnes dont aucune pub n'a encore sa page.
  const parLesPubs = new Set(ads.map((a) => a.campagne_id))
  for (const s of adsets) if (!parLesPubs.has(s.campagne_id)) noter(s.campagne_id, s.page)

  const sortie = new Map<string, Reperage>()
  for (const m of metas) {
    const compte = compteDe.get(m.compte.id)
    const reconnu = m.plan ? null : lireCampagne(m.nom, tagsDe.get(m.id) ?? [], clients).client
    sortie.set(m.id, {
      client: m.plan ? { id: m.plan.client_id, nom: m.plan.client_nom } : reconnu ? { id: reconnu.id, nom: reconnu.nom } : null,
      compte: { id: m.compte.id, nom: m.compte.nom || m.compte.id },
      bm: compte?.bm_id ? { id: compte.bm_id, nom: compte.bm_nom || `BM ${compte.bm_id}` } : null,
      pages: [...(pagesDe.get(m.id) ?? [])].map((id) => ({ id, nom: nomPage.get(id) || `Page ${id}` })),
    })
  }
  return sortie
}

// Une campagne passe-t-elle les filtres ? « sauf » : un filtre laissé de côté, pour savoir quels choix lui proposer.
export function passe(r: Reperage | undefined, f: Record<CleFiltre, string>, sauf?: CleFiltre): boolean {
  if (!r) return false
  const un = (cle: CleFiltre, valeurs: string[]) => cle === sauf || !f[cle] || (f[cle] === SANS ? valeurs.length === 0 : valeurs.includes(f[cle]))
  return un('client', r.client ? [r.client.id] : []) && un('compte', [r.compte.id]) && un('bm', r.bm ? [r.bm.id] : []) && un('page', r.pages.map((p) => p.id))
}

// Les choix d'un filtre : ce qu'on trouve dans les campagnes qui passent les autres filtres, avec leur nombre de campagnes.
export function choixDe(cle: CleFiltre, metas: CampagneMeta[], reperes: Map<string, Reperage>, f: Record<CleFiltre, string>): { id: string; nom: string; n: number }[] {
  const comptes = new Map<string, { id: string; nom: string; n: number }>()
  for (const m of metas) {
    const r = reperes.get(m.id)
    if (!r || !passe(r, f, cle)) continue
    const valeurs: Facette[] = cle === 'client' ? (r.client ? [r.client] : []) : cle === 'compte' ? [r.compte] : cle === 'bm' ? (r.bm ? [r.bm] : []) : r.pages
    for (const v of valeurs.length ? valeurs : [{ id: SANS, nom: '' }]) comptes.set(v.id, { id: v.id, nom: v.nom, n: (comptes.get(v.id)?.n ?? 0) + 1 })
  }
  return [...comptes.values()].sort((a, b) => Number(a.id === SANS) - Number(b.id === SANS) || a.nom.localeCompare(b.nom, 'fr'))
}
