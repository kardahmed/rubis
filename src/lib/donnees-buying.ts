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

type Jour = { campagne_id: string; adset_id: string; ad_id: string; compte_id: string; jour: string; depense: number; impressions: number; clics: number; clics_lien: number; resultats: number | null; resultat_type: string }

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
async function chiffresSurPeriode(comptes: Map<string, string>, depuis: string, jusqua: string, cle: 'campagne_id' | 'adset_id' | 'ad_id' = 'campagne_id', campagnes?: string[]): Promise<Map<string, ChiffresPeriode>> {
  const supabase = await createClient()
  const ids = [...comptes.keys()]
  if (ids.length === 0) return new Map()
  const devises = [...new Set([...comptes.values()].filter((d) => d !== 'USD'))]
  const [jours, miens, marche] = await Promise.all([
    toutes<Jour>('Lecture des chiffres par jour', (de, a) => {
      const q = supabase.from('meta_jours').select('campagne_id,adset_id,ad_id,compte_id,jour,depense,impressions,clics,clics_lien,resultats,resultat_type').in('compte_id', ids).gte('jour', depuis).lte('jour', jusqua)
      return (campagnes ? q.in('campagne_id', campagnes) : q).order('ad_id').order('jour').range(de, a)
    }),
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
    const c = parCampagne.get(j[cle]) ?? { depense: 0, dollars: 0, impressions: 0, couverture: null, clics: 0, clics_lien: 0, resultats: null, resultat_type: j.resultat_type }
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
    parCampagne.set(j[cle], c)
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

// ---------- Onglets Ad sets et Ads ----------

export type LigneNiveau = {
  id: string
  nom: string
  campagne: { id: string; nom: string }
  adset: { id: string; nom: string } | null
  etat: string
  budget: { jour: number | null; total: number | null } | null
  fin: string | null
  devise: string
  compte: string
  chiffres: ChiffresPeriode | null
}

// Les ad sets ou les pubs des campagnes données, avec leurs chiffres sur la période.
export async function lireNiveau(niveau: 'adset' | 'ad', campagnes: { id: string; nom: string; compte: { id: string; devise: string } }[], periode: Periode, adsetsChoisis: string[] = []): Promise<LigneNiveau[]> {
  const supabase = await createClient()
  const ids = campagnes.map((c) => c.id)
  if (ids.length === 0) return []
  const parCampagne = new Map(campagnes.map((c) => [c.id, c]))
  type Brut = { id: string; campagne_id: string; adset_id?: string; nom: string; etat: string; budget_jour?: number | null; budget_total?: number | null; fin?: string | null }
  const bruts: Brut[] = []
  const nomsAdsets = new Map<string, string>()
  for (let i = 0; i < ids.length; i += 100) {
    const paquet = ids.slice(i, i + 100)
    const adsets = await toutes<Brut>('Lecture des ad sets de Meta', (de, a) => supabase.from('meta_adsets').select('id,campagne_id,nom,etat,budget_jour,budget_total,fin').in('campagne_id', paquet).order('id').range(de, a))
    for (const x of adsets) nomsAdsets.set(x.id, x.nom)
    if (niveau === 'adset') bruts.push(...adsets)
    else bruts.push(...(await toutes<Brut>('Lecture des pubs de Meta', (de, a) => supabase.from('meta_ads').select('id,campagne_id,adset_id,nom,etat').in('campagne_id', paquet).order('id').range(de, a))))
  }
  const gardes = niveau === 'ad' && adsetsChoisis.length ? bruts.filter((b) => b.adset_id && adsetsChoisis.includes(b.adset_id)) : bruts
  const cle = niveau === 'adset' ? 'adset_id' : 'ad_id'
  let chiffres: Map<string, ChiffresPeriode>
  if (periode.depuis) {
    chiffres = await chiffresSurPeriode(new Map(campagnes.map((c) => [c.compte.id, c.compte.devise])), periode.depuis, periode.jusqua, cle, ids)
  } else {
    chiffres = new Map()
    const gIds = gardes.map((g) => g.id)
    for (let i = 0; i < gIds.length; i += 200) {
      const paquet = gIds.slice(i, i + 200)
      const [{ data: totaux }, dollars] = await Promise.all([
        supabase.from('meta_totaux').select('id,depense,impressions,couverture,clics,clics_lien,resultats,resultat_type').eq('niveau', niveau).in('id', paquet),
        toutes<{ adset_id: string; ad_id: string; depense: number; dollars: number | null; jours_sans_taux: number }>('Lecture des dépenses en dollars', (de, a) => supabase.from('meta_dollars_ads').select('adset_id,ad_id,depense,dollars,jours_sans_taux').in(cle, paquet).order('ad_id').range(de, a)),
      ])
      const cumul = new Map<string, { depense: number; dollars: number; manque: boolean }>()
      for (const d of dollars) {
        const k = d[cle]
        const c = cumul.get(k) ?? { depense: 0, dollars: 0, manque: false }
        c.depense += Number(d.depense)
        c.dollars += Number(d.dollars ?? 0)
        c.manque ||= d.dollars === null || Number(d.jours_sans_taux) > 0
        cumul.set(k, c)
      }
      for (const t of (totaux ?? []) as { id: string; depense: number; impressions: number; couverture: number; clics: number; clics_lien: number; resultats: number | null; resultat_type: string }[]) {
        const c = cumul.get(t.id)
        const depense = Number(t.depense)
        const juste = !!c && !c.manque && Math.abs(c.depense - depense) <= Math.max(1, depense * 0.01)
        chiffres.set(t.id, { depense, dollars: juste && c ? c.dollars : null, impressions: Number(t.impressions), couverture: Number(t.couverture), clics: Number(t.clics), clics_lien: Number(t.clics_lien), resultats: t.resultats === null ? null : Number(t.resultats), resultat_type: t.resultat_type })
      }
    }
  }
  return gardes
    .map((b) => {
      const c = parCampagne.get(b.campagne_id)!
      const ch = chiffres.get(b.id) ?? null
      return {
        id: b.id,
        nom: b.nom,
        campagne: { id: c.id, nom: c.nom },
        adset: b.adset_id ? { id: b.adset_id, nom: nomsAdsets.get(b.adset_id) ?? '' } : null,
        etat: b.etat,
        budget: niveau === 'adset' ? { jour: b.budget_jour ? Number(b.budget_jour) / 100 : null, total: b.budget_total ? Number(b.budget_total) / 100 : null } : null,
        fin: b.fin ?? null,
        devise: c.compte.devise,
        compte: c.compte.id,
        chiffres: ch && devise(c.compte.devise, ch),
      }
    })
    .sort((a, b) => Number(b.etat === 'ACTIVE') - Number(a.etat === 'ACTIVE') || (b.chiffres?.depense ?? 0) - (a.chiffres?.depense ?? 0))
}
// Un compte en dollars n'a pas besoin de taux.
const devise = (d: string, c: ChiffresPeriode): ChiffresPeriode => (d === 'USD' ? { ...c, dollars: c.depense } : c)
