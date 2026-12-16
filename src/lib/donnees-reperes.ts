import type { CampagneMeta } from './donnees-campagnes-meta'
import { calculerReperes, cleDe, direPays, paysDuCiblage, type Repere } from './reperes'
import { createClient } from './supabase/server'

// Repères maison (ligne 7) : les repères se recalculent à chaque affichage, sur les campagnes que Rubis a lues chez Meta.
// Le pays d'une campagne est celui que visent ses ad sets.

export type Reperes = {
  liste: Repere[]
  // Le repère d'une campagne, selon ce qu'elle (ou un de ses ad sets, une de ses pubs) compte.
  de: (campagneId: string, resultatType: string) => Repere | undefined
  // « Ton coût du planning », par clé de repère.
  couts: Record<string, number>
}

export async function lireReperes(metas: CampagneMeta[]): Promise<Reperes> {
  const supabase = await createClient()
  const geo = new Map<string, Set<string>>()
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supabase.from('meta_adsets').select('campagne_id,geo:ciblage->geo_locations').order('id').range(de, de + 999)
    if (error) throw new Error(`Lecture des ciblages : ${error.message}`)
    for (const a of (data ?? []) as { campagne_id: string; geo: unknown }[]) {
      const pays = geo.get(a.campagne_id) ?? new Set<string>()
      for (const p of paysDuCiblage(a.geo)) pays.add(p)
      geo.set(a.campagne_id, pays)
    }
    if ((data ?? []).length < 1000) break
  }
  const paysDe = new Map(metas.map((m) => [m.id, direPays([...(geo.get(m.id) ?? [])].sort())]))
  const objectifDe = new Map(metas.map((m) => [m.id, m.objectif]))
  const liste = calculerReperes(
    metas.flatMap((m) => {
      const t = m.totaux
      return t ? [{ objectif: m.objectif, resultat_type: t.resultat_type, pays: paysDe.get(m.id) ?? 'Pays inconnu', dollars: m.compte.devise === 'USD' ? t.depense : t.dollars, resultats: t.resultats, impressions: t.impressions }] : []
    }),
  )
  const parCle = new Map(liste.map((r) => [r.cle, r]))
  // Tant que la base n'a pas la table, aucun coût du planning.
  const { data: couts } = await supabase.from('reperes_couts').select('cle,cout')
  return {
    liste,
    de: (campagneId, resultatType) => {
      const cle = cleDe(objectifDe.get(campagneId) ?? '', resultatType, paysDe.get(campagneId) ?? 'Pays inconnu')
      return cle ? parCle.get(cle) : undefined
    },
    couts: Object.fromEntries(((couts ?? []) as { cle: string; cout: number }[]).map((c) => [c.cle, Number(c.cout)])),
  }
}
