import { aujourdhui } from './calculs'
import { listerToutesCampagnes, type CampagneSuivie } from './donnees'
import { listerCampagnesMeta, type CampagneMeta } from './donnees-campagnes-meta'
import { createClient } from './supabase/server'

// Media buying : tout ce qui est chez Meta, avec la campagne du plan qui lui est attribuée, et les chiffres
// sur la période choisie (depuis le début, ou les N derniers jours).

export type Periode = { cle: string; label: string; depuis: string | null; jusqua: string }
export type ChiffresPeriode = {
  depense: number
  dollars: number | null
  impressions: number
  // La couverture ne s'additionne pas jour après jour : connue seulement depuis le début.
  couverture: number | null
  clics: number
  clics_lien: number
  resultats: number | null
  resultat_type: string
}
export type LigneBuying = {
  id: string
  meta: CampagneMeta | null
  plan: CampagneSuivie | null
  budgetMeta: { jour: number | null; total: number | null } | null
  chiffres: ChiffresPeriode | null
  statut: 'brouillon' | 'active' | 'pause' | 'terminee'
  // Attribuée à moi : comptée en dépense, jamais facturée.
  interne: boolean
}

const decaler = (jour: string, n: number) => new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
export function periodeDe(cle: string): Periode {
  const jour = aujourdhui()
  if (cle === '7') return { cle, label: '7 derniers jours', depuis: decaler(jour, -6), jusqua: jour }
  if (cle === '30') return { cle, label: '30 derniers jours', depuis: decaler(jour, -29), jusqua: jour }
  if (cle === 'mois') return { cle, label: 'Ce mois-ci', depuis: `${jour.slice(0, 8)}01`, jusqua: jour }
  if (cle === 'hier') return { cle, label: 'Hier', depuis: decaler(jour, -1), jusqua: decaler(jour, -1) }
  return { cle: '', label: 'Depuis le début', depuis: null, jusqua: jour }
}
export const PERIODES = ['', 'hier', '7', '30', 'mois']

type Jour = { campagne_id: string; compte_id: string; jour: string; depense: number; impressions: number; clics: number; clics_lien: number; resultats: number | null; resultat_type: string }

async function toutes<T>(quoi: string, lire: (de: number, a: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const lignes: T[] = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await lire(de, de + 999)
    if (error) throw new Error(`${quoi} : ${error.message}`)
    const page = (data ?? []) as T[]
    lignes.push(...page)
    if (page.length < 1000) return lignes
  }
}

// Les chiffres de chaque campagne sur une période, jour par jour, convertis en dollars au taux de chaque jour
// (mon taux de la période s'il existe, sinon celui du marché), comme partout dans Rubis.
async function chiffresSurPeriode(comptes: Map<string, string>, depuis: string, jusqua: string): Promise<Map<string, ChiffresPeriode>> {
  const supabase = await createClient()
  const ids = [...comptes.keys()]
  if (ids.length === 0) return new Map()
  const devises = [...new Set([...comptes.values()].filter((d) => d !== 'USD'))]
  const [jours, miens, marche] = await Promise.all([
    toutes<Jour>('Lecture des chiffres par jour', (de, a) =>
      supabase.from('meta_jours').select('campagne_id,compte_id,jour,depense,impressions,clics,clics_lien,resultats,resultat_type').in('compte_id', ids).gte('jour', depuis).lte('jour', jusqua).order('ad_id').order('jour').range(de, a),
    ),
    devises.length ? toutes<{ devise: string; depuis: string; valeur_dollar: number }>('Lecture de mes taux', (de, a) => supabase.from('meta_taux_periodes').select('devise,depuis,valeur_dollar').in('devise', devises).lte('depuis', jusqua).order('depuis').range(de, a)) : Promise.resolve([]),
    devises.length ? toutes<{ devise: string; jour: string; valeur_dollar: number }>('Lecture des taux du marché', (de, a) => supabase.from('meta_taux').select('devise,jour,valeur_dollar').in('devise', devises).gte('jour', decaler(depuis, -15)).lte('jour', jusqua).order('jour').range(de, a)) : Promise.resolve([]),
  ])
  // Le taux d'un jour : le dernier connu à ce jour.
  const tauxDu = (devise: string, jour: string): number | null => {
    const p = miens.filter((t) => t.devise === devise && t.depuis <= jour).pop()
    if (p) return Number(p.valeur_dollar)
    const m = marche.filter((t) => t.devise === devise && t.jour <= jour).pop()
    return m ? Number(m.valeur_dollar) : null
  }
  const parCampagne = new Map<string, ChiffresPeriode>()
  for (const j of jours) {
    const c = parCampagne.get(j.campagne_id) ?? { depense: 0, dollars: 0, impressions: 0, couverture: null, clics: 0, clics_lien: 0, resultats: null, resultat_type: j.resultat_type }
    const devise = comptes.get(j.compte_id) ?? 'USD'
    const depense = Number(j.depense)
    c.depense += depense
    if (c.dollars !== null) {
      if (devise === 'USD') c.dollars += depense
      else if (depense > 0) {
        const t = tauxDu(devise, j.jour)
        c.dollars = t === null ? null : c.dollars + depense * t
      }
    }
    c.impressions += Number(j.impressions)
    c.clics += Number(j.clics)
    c.clics_lien += Number(j.clics_lien)
    if (j.resultats !== null) c.resultats = (c.resultats ?? 0) + Number(j.resultats)
    if (!c.resultat_type) c.resultat_type = j.resultat_type
    parCampagne.set(j.campagne_id, c)
  }
  return parCampagne
}

export async function lireBuying(periode: Periode): Promise<LigneBuying[]> {
  const supabase = await createClient()
  const [metas, plans, internes] = await Promise.all([
    listerCampagnesMeta(),
    listerToutesCampagnes(),
    // Tant que la table n'existe pas, aucune n'est interne.
    supabase.from('meta_internes').select('meta_campagne_id').then((r) => new Set(((r.data ?? []) as { meta_campagne_id: string }[]).map((x) => x.meta_campagne_id))),
  ])
  const ids = metas.map((m) => m.id)
  const budgets = new Map<string, { jour: number | null; total: number | null }>()
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from('meta_campagnes').select('id,budget_jour,budget_total').in('id', ids.slice(i, i + 200))
    if (error) throw new Error(`Lecture des budgets de Meta : ${error.message}`)
    for (const b of data as { id: string; budget_jour: number | null; budget_total: number | null }[]) budgets.set(b.id, { jour: b.budget_jour === null ? null : Number(b.budget_jour) / 100, total: b.budget_total === null ? null : Number(b.budget_total) / 100 })
  }
  const comptes = new Map(metas.map((m) => [m.compte.id, m.compte.devise]))
  const surPeriode = periode.depuis ? await chiffresSurPeriode(comptes, periode.depuis, periode.jusqua) : null
  const planDe = new Map(plans.filter((p) => p.meta_campagne_id).map((p) => [p.meta_campagne_id as string, p]))
  const statutDe = (m: CampagneMeta | null, p: CampagneSuivie | null): LigneBuying['statut'] => {
    if (p && !p.meta_publiee_le) return 'brouillon'
    if (p?.etat === 'terminee') return 'terminee'
    if (m && m.diffuse) return 'active'
    if (m && ['DELETED', 'ARCHIVED'].includes(m.etat)) return 'terminee'
    return 'pause'
  }
  const lignes: LigneBuying[] = metas.map((m) => {
    const p = planDe.get(m.id) ?? null
    const t = m.totaux
    const chiffres: ChiffresPeriode | null = surPeriode
      ? (surPeriode.get(m.id) ?? null)
      : t
        ? { depense: t.depense, dollars: m.compte.devise === 'USD' ? t.depense : t.dollars, impressions: t.impressions, couverture: t.couverture, clics: t.clics, clics_lien: t.clics_lien, resultats: t.resultats, resultat_type: t.resultat_type }
        : null
    return { id: m.id, meta: m, plan: p, budgetMeta: budgets.get(m.id) ?? null, chiffres, statut: statutDe(m, p), interne: !p && internes.has(m.id) }
  })
  // Les brouillons envoyés depuis le planning et pas encore relus chez Meta.
  const vus = new Set(ids)
  for (const p of plans) if (p.meta_campagne_id && !vus.has(p.meta_campagne_id) && p.etat !== 'terminee') lignes.push({ id: p.meta_campagne_id, meta: null, plan: p, budgetMeta: null, chiffres: null, statut: statutDe(null, p), interne: false })
  const rang = { brouillon: 0, active: 1, pause: 2, terminee: 3 }
  return lignes.sort((a, b) => rang[a.statut] - rang[b.statut] || (b.chiffres?.dollars ?? b.chiffres?.depense ?? 0) - (a.chiffres?.dollars ?? a.chiffres?.depense ?? 0))
}
