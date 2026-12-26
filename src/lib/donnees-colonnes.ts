import { CATALOGUE_META, PREREGLAGE_DEFAUT, colonnesValables, lireFormule, type Catalogue, type FormatIndicateur, type Indicateur, type MonPrereglage, type ReglagesColonnes } from './colonnes'
import { CATALOGUE_TIKTOK } from './colonnes-tiktok'
import { lireLargeurs, type Largeurs } from './largeurs'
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

// Les colonnes de Meta, ou celles de l'onglet TikTok (lot E, maquette validée le 25/12/2026) : chacune a ses tables et son catalogue.
export type PlateformeColonnes = 'meta' | 'tiktok'
export const TABLES_COLONNES: Record<PlateformeColonnes, { reglages: string; prereglages: string; indicateurs: string; catalogue: Catalogue }> = {
  meta: { reglages: 'buying_reglages', prereglages: 'buying_prereglages', indicateurs: 'buying_indicateurs', catalogue: CATALOGUE_META },
  tiktok: { reglages: 'tiktok_buying_reglages', prereglages: 'tiktok_buying_prereglages', indicateurs: 'tiktok_buying_indicateurs', catalogue: CATALOGUE_TIKTOK },
}

export async function lireReglagesColonnes(plateforme: PlateformeColonnes = 'meta'): Promise<{ reglages: ReglagesColonnes; miens: MonPrereglage[]; indicateurs: Indicateur[]; largeurs: Largeurs }> {
  const supabase = await createClient()
  const t = TABLES_COLONNES[plateforme]
  // La largeur des colonnes (26/12/2026) vient avec ; si elle ne se lit pas, les colonnes choisies se lisent quand même.
  const lireAvecLargeurs = async () => {
    const avec = await supabase.from(t.reglages).select('prereglage,colonnes,largeurs').maybeSingle()
    return avec.error ? await supabase.from(t.reglages).select('prereglage,colonnes').maybeSingle() : avec
  }
  const [r, p, i] = await Promise.all([
    lireAvecLargeurs(),
    supabase.from(t.prereglages).select('id,nom,colonnes').order('nom'),
    supabase.from(t.indicateurs).select('id,nom,formule,format,description').order('nom'),
  ])
  // Une lecture qui échoue ne casse pas l'écran : il garde le préréglage de départ.
  const indicateurs = ((i.data ?? []) as { id: string; nom: string; formule: unknown; format: string; description: string }[]).flatMap((x): Indicateur[] => {
    const formule = lireFormule(x.formule, t.catalogue)
    return formule ? [{ id: x.id, nom: x.nom, formule, format: (['nombre', 'pourcentage', 'dollars'].includes(x.format) ? x.format : 'nombre') as FormatIndicateur, description: x.description ?? '' }] : []
  })
  const miens = ((p.data ?? []) as { id: string; nom: string; colonnes: unknown }[]).map((x) => ({ id: x.id, nom: x.nom, colonnes: colonnesValables(x.colonnes, indicateurs, t.catalogue) }))
  const brut = r.data as { prereglage: string; colonnes: unknown; largeurs?: unknown } | null
  return { reglages: { prereglage: brut?.prereglage || PREREGLAGE_DEFAUT, colonnes: colonnesValables(brut?.colonnes, indicateurs, t.catalogue) }, miens, indicateurs, largeurs: lireLargeurs(brut?.largeurs) }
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
