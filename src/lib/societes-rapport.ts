import type { Rattachee } from './rapport'
import type { Periode } from './periodes'
import { createClient } from './supabase/server'

// Le rapport téléchargé depuis l'espace et la recommandation de sa page Ads (27/12/2026) : ce que l'espace ne lit pas déjà.

// Une société du rapport, telle que la base la rend : ses campagnes de Meta rattachées et son analyse validée.
export type SocieteRapport = {
  id: string
  nom: string
  rattachees: Rattachee[] | null
  analyse: { id: string; du: string | null; au: string; valide_le: string; texte: unknown } | null
}

// Ce que l'espace ne lit pas déjà (fonction espace_rapport, migration 20261228010000). « periode » vide : la dernière analyse
// validée de chaque société, quelle que soit sa période. Tant que la base n'a pas la fonction : rien, et le rapport sort sans
// les campagnes rattachées ni l'analyse.
export async function lireSocietesRapport(societe: string | null, periode: Periode | null): Promise<SocieteRapport[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_rapport', { p_societe: societe, p_du: periode?.depuis ?? null, p_au: periode?.jusqua ?? null })
  if (error) {
    if (!/espace_rapport|PGRST202|42883/.test(`${error.code} ${error.message}`)) console.warn(`[rapport espace] ${error.message}`)
    return []
  }
  const lues = (data as { societes?: unknown } | null)?.societes
  return Array.isArray(lues) ? (lues as SocieteRapport[]) : []
}

