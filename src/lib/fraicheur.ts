import type { SupabaseClient } from '@supabase/supabase-js'

// L'heure des chiffres de Media buying (maquette validée par Ahmad le 27/12/2026) : quand Rubis a lu chez Meta ou chez TikTok
// les chiffres affichés, et si la plateforme a demandé d'attendre. « comptes » : les comptes pub dont la page montre les
// chiffres et qui comptent (le compte choisi, sinon ceux qui diffusent, sinon tous) ; seuls les miens restent.
export type Plateforme = 'meta' | 'tiktok'
export type Fraicheur = { lu: string | null; reprise: string | null; comptes: string[] }

// Quand la plateforme demande d'attendre sans dire combien de temps : un quart d'heure.
const ATTENTE_MINUTES = 15

export const comptesValables = (comptes: unknown): string[] =>
  Array.isArray(comptes) ? [...new Set(comptes.filter((c): c is string => typeof c === 'string' && /^\d{1,32}$/.test(c)))].slice(0, 50) : []

// « maximum » : la page montre les totaux depuis le début (les totaux lus) ; sinon les chiffres jour par jour (les jours récents lus).
export async function fraicheur(supabase: SupabaseClient, plateforme: Plateforme, comptes: string[], maximum: boolean): Promise<Fraicheur> {
  const meta = plateforme === 'meta'
  const colonne = meta ? (maximum ? 'totaux_lus_le' : 'recent_lu_le') : maximum ? 'totaux_le' : 'lu_le'
  const vide: Fraicheur = { lu: null, reprise: null, comptes: [] }
  if (!comptes.length) return vide
  const { data, error } = await supabase
    .from(meta ? 'meta_comptes' : 'tiktok_comptes')
    .select(`id,${colonne}`)
    .eq('lu', true)
    .eq('donne', true)
    .in('id', comptes)
  if (error || !data?.length) return vide
  const lignes = data as unknown as Record<string, string | null>[]
  const ids = lignes.map((l) => String(l.id))
  // L'heure la plus ancienne des comptes concernés : celle qui dit vrai pour toute la page.
  const heures = lignes.map((l) => l[colonne])
  const lu = heures.some((h) => !h) ? null : (heures as string[]).sort()[0]

  // La dernière étape de lecture de ces comptes : si la plateforme y a demandé d'attendre, l'heure du prochain essai.
  let reprise: string | null = null
  const { data: etapes } = await supabase
    .from(meta ? 'meta_lectures' : 'tiktok_lectures')
    .select(meta ? 'debut,duree_ms,etat,message' : 'debut,fin,etat,message')
    .in('compte_id', ids)
    .order('debut', { ascending: false })
    .limit(1)
  const derniere = (etapes?.[0] ?? null) as { debut: string; duree_ms?: number; fin?: string | null; etat: string; message: string } | null
  if (derniere?.etat === 'limite') {
    const fin = derniere.fin ? Date.parse(derniere.fin) : Date.parse(derniere.debut) + (Number(derniere.duree_ms) || 0)
    const minutes = Number(/reprise dans (\d{1,4}) min/.exec(derniere.message ?? '')?.[1]) || ATTENTE_MINUTES
    const quand = fin + minutes * 60_000
    if (Number.isFinite(quand) && quand > Date.now()) reprise = new Date(quand).toISOString()
  }
  return { lu, reprise, comptes: ids }
}
