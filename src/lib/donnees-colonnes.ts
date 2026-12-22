import { PREREGLAGE_DEFAUT, colonnesValables, lireFormule, type FormatIndicateur, type Indicateur, type MonPrereglage, type ReglagesColonnes } from './colonnes'
import { toutes } from './donnees-buying'
import type { Periode } from './periodes'
import { createClient } from './supabase/server'

// Media buying, « Colonnes » : ce que j'ai choisi d'afficher, mes préréglages, mes indicateurs,
// et les sommes Vidéo et Interactions que certaines colonnes demandent.

export type Plus = { lectures: number; vues_3s: number; thruplays: number; p25: number; p50: number; p75: number; p95: number; p100: number; reactions: number; commentaires: number; partages: number; enregistrements: number; conversations: number; appels: number; appels_20s: number; appels_60s: number; interactions_publication: number; jaime_page: number; nouveaux_contacts: number; vues_destination: number; prospects: number; achats: number; inscriptions: number }
const CLES_PLUS = ['lectures', 'vues_3s', 'thruplays', 'p25', 'p50', 'p75', 'p95', 'p100', 'reactions', 'commentaires', 'partages', 'enregistrements', 'conversations', 'appels', 'appels_20s', 'appels_60s', 'interactions_publication', 'jaime_page', 'nouveaux_contacts', 'vues_destination', 'prospects', 'achats', 'inscriptions'] as const
export const plusVide = (): Plus => ({ lectures: 0, vues_3s: 0, thruplays: 0, p25: 0, p50: 0, p75: 0, p95: 0, p100: 0, reactions: 0, commentaires: 0, partages: 0, enregistrements: 0, conversations: 0, appels: 0, appels_20s: 0, appels_60s: 0, interactions_publication: 0, jaime_page: 0, nouveaux_contacts: 0, vues_destination: 0, prospects: 0, achats: 0, inscriptions: 0 })
export const ajouterPlus = (a: Plus, b: Plus) => {
  for (const k of CLES_PLUS) a[k] += b[k]
  return a
}

export async function lireReglagesColonnes(): Promise<{ reglages: ReglagesColonnes; miens: MonPrereglage[]; indicateurs: Indicateur[] }> {
  const supabase = await createClient()
  const [r, p, i] = await Promise.all([
    supabase.from('buying_reglages').select('prereglage,colonnes').maybeSingle(),
    supabase.from('buying_prereglages').select('id,nom,colonnes').order('nom'),
    supabase.from('buying_indicateurs').select('id,nom,formule,format,description').order('nom'),
  ])
  // Une lecture qui échoue ne casse pas l'écran : il garde le préréglage de départ.
  const indicateurs = ((i.data ?? []) as { id: string; nom: string; formule: unknown; format: string; description: string }[]).flatMap((x): Indicateur[] => {
    const formule = lireFormule(x.formule)
    return formule ? [{ id: x.id, nom: x.nom, formule, format: (['nombre', 'pourcentage', 'dollars'].includes(x.format) ? x.format : 'nombre') as FormatIndicateur, description: x.description ?? '' }] : []
  })
  const miens = ((p.data ?? []) as { id: string; nom: string; colonnes: unknown }[]).map((x) => ({ id: x.id, nom: x.nom, colonnes: colonnesValables(x.colonnes, indicateurs) }))
  const brut = r.data as { prereglage: string; colonnes: unknown } | null
  return { reglages: { prereglage: brut?.prereglage || PREREGLAGE_DEFAUT, colonnes: colonnesValables(brut?.colonnes, indicateurs) }, miens, indicateurs }
}

// Les sommes Vidéo et Interactions de chaque campagne, ad set ou pub des campagnes données, sur la période.
export async function lireSommes(niveau: 'campagne' | 'adset' | 'ad', periode: Periode, campagnes: string[]): Promise<Map<string, Plus>> {
  const sortie = new Map<string, Plus>()
  if (campagnes.length === 0) return sortie
  const supabase = await createClient()
  for (let k = 0; k < campagnes.length; k += 200) {
    const paquet = campagnes.slice(k, k + 200)
    const lignes = await toutes<{ id: string } & Record<(typeof CLES_PLUS)[number], number | string | null>>('Lecture des sommes vidéo et interactions', (de, a) =>
      supabase.rpc('meta_sommes', { p_niveau: niveau, p_depuis: periode.depuis ?? null, p_jusqua: periode.jusqua, p_campagnes: paquet }).range(de, a),
    )
    for (const l of lignes) {
      const plus = plusVide()
      for (const c of CLES_PLUS) plus[c] = Number(l[c] ?? 0) || 0
      sortie.set(l.id, plus)
    }
  }
  return sortie
}
