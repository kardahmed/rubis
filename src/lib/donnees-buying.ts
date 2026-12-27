import { listerToutesCampagnes, type CampagneSuivie } from './donnees'
import { listerCampagnesMeta, type CampagneMeta } from './donnees-campagnes-meta'
import { createClient } from './supabase/server'

// Media buying : tout ce qui est chez Meta, avec la campagne du plan qui lui est attribuée, et les chiffres
// sur la période choisie (depuis le début, ou les N derniers jours).

import type { Periode } from './periodes'
export type { Periode }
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
  // Rattachée à un client sans bon de commande (17/12/2026) : chez lui, sans montant ni plan.
  rattache: { client_id: string; client_nom: string } | null
}

const decaler = (jour: string, n: number) => new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
// Les périodes viennent de lib/periodes (raccourcis et dates choisies, 15/12/2026).
export { periodeDe } from './periodes'

type Jour = { campagne_id: string; adset_id: string; ad_id: string; compte_id: string; jour: string; depense: number; impressions: number; clics: number; clics_lien: number; resultats: number | null; resultat_type: string }

export async function toutes<T>(quoi: string, lire: (de: number, a: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const lignes: T[] = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await lire(de, de + 999)
    if (error) throw new Error(`${quoi} : ${error.message}`)
    const page = (data ?? []) as T[]
    lignes.push(...page)
    if (page.length < 1000) return lignes
  }
}

// Le taux d'un jour, pour chaque devise : mon taux de la période s'il existe, sinon celui du marché, le dernier connu à ce jour.
// Sans date de départ : tout ce qui est connu.
export async function lireTauxDuJour(devises: string[], depuis: string | null, jusqua: string): Promise<(devise: string, jour: string) => number | null> {
  if (devises.length === 0) return () => null
  const supabase = await createClient()
  const [miens, marche] = await Promise.all([
    toutes<{ devise: string; depuis: string; valeur_dollar: number }>('Lecture de mes taux', (de, a) => supabase.from('meta_taux_periodes').select('devise,depuis,valeur_dollar').in('devise', devises).lte('depuis', jusqua).order('depuis').range(de, a)),
    toutes<{ devise: string; jour: string; valeur_dollar: number }>('Lecture des taux du marché', (de, a) => {
      const q = supabase.from('meta_taux').select('devise,jour,valeur_dollar').in('devise', devises).lte('jour', jusqua)
      return (depuis ? q.gte('jour', decaler(depuis, -15)) : q).order('jour').range(de, a)
    }),
  ])
  return (devise, jour) => {
    const p = miens.filter((t) => t.devise === devise && t.depuis <= jour).pop()
    if (p) return Number(p.valeur_dollar)
    const m = marche.filter((t) => t.devise === devise && t.jour <= jour).pop()
    return m ? Number(m.valeur_dollar) : null
  }
}

// Les chiffres de chaque campagne sur une période, jour par jour, convertis en dollars au taux de chaque jour
// (mon taux de la période s'il existe, sinon celui du marché), comme partout dans Rubis.
async function chiffresSurPeriode(comptes: Map<string, string>, depuis: string, jusqua: string, cle: 'campagne_id' | 'adset_id' | 'ad_id' = 'campagne_id', campagnes?: string[]): Promise<Map<string, ChiffresPeriode>> {
  const supabase = await createClient()
  const ids = [...comptes.keys()]
  if (ids.length === 0) return new Map()
  const devises = [...new Set([...comptes.values()].filter((d) => d !== 'USD'))]
  const [jours, tauxDu] = await Promise.all([
    toutes<Jour>('Lecture des chiffres par jour', (de, a) => {
      const q = supabase.from('meta_jours').select('campagne_id,adset_id,ad_id,compte_id,jour,depense,impressions,clics,clics_lien,resultats,resultat_type').in('compte_id', ids).gte('jour', depuis).lte('jour', jusqua)
      return (campagnes ? q.in('campagne_id', campagnes) : q).order('ad_id').order('jour').range(de, a)
    }),
    lireTauxDuJour(devises, depuis, jusqua),
  ])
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

// La période d'avant (ligne 5, maquette validée le 15/12/2026) : la même durée, juste avant. « Depuis le début » n'en a pas.
export function periodeAvant(p: Periode): Periode | null {
  if (!p.depuis) return null
  const jours = Math.round((Date.parse(`${p.jusqua}T00:00:00Z`) - Date.parse(`${p.depuis}T00:00:00Z`)) / 86400000) + 1
  return { cle: 'dates', label: 'Période d’avant', depuis: decaler(p.depuis, -jours), jusqua: decaler(p.depuis, -1) }
}

// Les chiffres de la période d'avant, par campagne, par ad set ou par pub : de quoi dire de combien chaque chiffre a bougé.
export async function lireChiffresAvant(niveau: 'campagne' | 'adset' | 'ad', campagnes: { id: string; compte: { id: string; devise: string } }[], avant: Periode): Promise<Map<string, ChiffresPeriode>> {
  if (!avant.depuis || campagnes.length === 0) return new Map()
  return chiffresSurPeriode(new Map(campagnes.map((c) => [c.compte.id, c.compte.devise])), avant.depuis, avant.jusqua, niveau === 'campagne' ? 'campagne_id' : niveau === 'adset' ? 'adset_id' : 'ad_id', campagnes.map((c) => c.id))
}

// Les campagnes de Meta rattachées à un client sans bon de commande, avec le nom du client. Rien tant que la table n'existe pas.
export async function lireRattachees(): Promise<Map<string, { client_id: string; client_nom: string }>> {
  const supabase = await createClient()
  const { data } = await supabase.from('meta_clients').select('meta_campagne_id,client_id,clients(nom)')
  const lues = (data ?? []) as unknown as { meta_campagne_id: string; client_id: string; clients: { nom: string } | { nom: string }[] | null }[]
  return new Map(lues.map((x) => [x.meta_campagne_id, { client_id: x.client_id, client_nom: (Array.isArray(x.clients) ? x.clients[0]?.nom : x.clients?.nom) ?? '' }]))
}

export async function lireBuying(periode: Periode): Promise<LigneBuying[]> {
  const supabase = await createClient()
  const [metas, plans, internes, rattaches] = await Promise.all([
    listerCampagnesMeta(),
    listerToutesCampagnes(),
    // Tant que la table n'existe pas, aucune n'est interne.
    supabase.from('meta_internes').select('meta_campagne_id').then((r) => new Set(((r.data ?? []) as { meta_campagne_id: string }[]).map((x) => x.meta_campagne_id))),
    lireRattachees(),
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
    const rattache = p ? null : (rattaches.get(m.id) ?? null)
    return { id: m.id, meta: m, plan: p, budgetMeta: budgets.get(m.id) ?? null, chiffres, statut: statutDe(m, p), interne: !p && !rattache && internes.has(m.id), rattache }
  })
  // Les brouillons envoyés depuis le planning et pas encore relus chez Meta.
  const vus = new Set(ids)
  for (const p of plans) if (p.meta_campagne_id && !vus.has(p.meta_campagne_id) && p.etat !== 'terminee') lignes.push({ id: p.meta_campagne_id, meta: null, plan: p, budgetMeta: null, chiffres: null, statut: statutDe(null, p), interne: false, rattache: null })
  // Les actives toujours en premier (demandé le 27/12/2026), puis les brouillons, en pause et terminées ; la plus grosse dépense d'abord.
  const rang = { active: 0, brouillon: 1, pause: 2, terminee: 3 }
  return lignes.sort((a, b) => rang[a.statut] - rang[b.statut] || (b.chiffres?.dollars ?? b.chiffres?.depense ?? 0) - (a.chiffres?.dollars ?? a.chiffres?.depense ?? 0))
}

// ---------- Onglets Ad sets et Ads ----------

export type LigneNiveau = {
  id: string
  nom: string
  campagne: { id: string; nom: string }
  adset: { id: string; nom: string } | null
  etat: string
  // L'interrupteur de l'objet lui-même (ACTIVE ou PAUSED). « etat » dit s'il diffuse vraiment (sa campagne peut être en pause).
  statut: string
  // L'apprentissage de l'ad set (celui de son ad set pour une pub) : LEARNING, SUCCESS, FAIL, ou vide.
  apprentissage: string
  budget: { jour: number | null; total: number | null } | null
  debut: string | null
  fin: string | null
  devise: string
  compte: string
  chiffres: ChiffresPeriode | null
  // Une pub : son visuel, lu chez Meta chaque heure (vignette, vidéo ou image, taille d'origine quand Meta la donne).
  creatif: { genre: 'video' | 'image' | ''; vignette: string; largeur: number | null; hauteur: number | null } | null
}

// De quelle campagne et de quel ad set sont ces pubs et ces ad sets : pour cocher tout seuls les niveaux du dessus,
// et pour décocher ce qui est dessous quand on décoche une campagne ou un ad set.
export async function lireParents(ads: string[], adsets: string[]) {
  const supabase = await createClient()
  const [a, s] = await Promise.all([
    ads.length ? supabase.from('meta_ads').select('id,campagne_id,adset_id').in('id', ads.slice(0, 500)) : { data: [], error: null },
    adsets.length ? supabase.from('meta_adsets').select('id,campagne_id').in('id', adsets.slice(0, 500)) : { data: [], error: null },
  ])
  if (a.error) throw new Error(`Lecture des pubs cochées : ${a.error.message}`)
  if (s.error) throw new Error(`Lecture des ad sets cochés : ${s.error.message}`)
  return {
    ads: new Map(((a.data ?? []) as { id: string; campagne_id: string; adset_id: string }[]).map((x) => [x.id, { campagne: x.campagne_id, adset: x.adset_id }])),
    adsets: new Map(((s.data ?? []) as { id: string; campagne_id: string }[]).map((x) => [x.id, x.campagne_id])),
  }
}

// Les ad sets ou les pubs des campagnes données, avec leurs chiffres sur la période.
export async function lireNiveau(niveau: 'adset' | 'ad', campagnes: { id: string; nom: string; compte: { id: string; devise: string } }[], periode: Periode, adsetsChoisis: string[] = []): Promise<LigneNiveau[]> {
  const supabase = await createClient()
  const ids = campagnes.map((c) => c.id)
  if (ids.length === 0) return []
  const parCampagne = new Map(campagnes.map((c) => [c.id, c]))
  type Brut = { id: string; campagne_id: string; adset_id?: string; nom: string; etat: string; statut?: string; budget_jour?: number | null; budget_total?: number | null; debut?: string | null; fin?: string | null; genre?: string; vignette?: string; largeur?: number | null; hauteur?: number | null; apprentissage?: string }
  const bruts: Brut[] = []
  const nomsAdsets = new Map<string, string>()
  const datesAdsets = new Map<string, { debut: string | null; fin: string | null }>()
  const apprentissages = new Map<string, string>()
  for (let i = 0; i < ids.length; i += 100) {
    const paquet = ids.slice(i, i + 100)
    const adsets = await toutes<Brut>('Lecture des ad sets de Meta', (de, a) => supabase.from('meta_adsets').select('id,campagne_id,nom,etat,statut,budget_jour,budget_total,debut,fin,apprentissage').in('campagne_id', paquet).order('id').range(de, a))
    for (const x of adsets) {
      nomsAdsets.set(x.id, x.nom)
      datesAdsets.set(x.id, { debut: x.debut ?? null, fin: x.fin ?? null })
      apprentissages.set(x.id, x.apprentissage ?? '')
    }
    if (niveau === 'adset') bruts.push(...adsets)
    else bruts.push(...(await toutes<Brut>('Lecture des pubs de Meta', (de, a) => supabase.from('meta_ads').select('id,campagne_id,adset_id,nom,etat,statut,genre,vignette,largeur,hauteur').in('campagne_id', paquet).order('id').range(de, a))))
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
        statut: b.statut ?? '',
        apprentissage: apprentissages.get(niveau === 'adset' ? b.id : (b.adset_id ?? '')) ?? '',
        budget: niveau === 'adset' ? { jour: b.budget_jour ? Number(b.budget_jour) / 100 : null, total: b.budget_total ? Number(b.budget_total) / 100 : null } : null,
        debut: b.debut ?? (b.adset_id ? (datesAdsets.get(b.adset_id)?.debut ?? null) : null),
        fin: b.fin ?? (b.adset_id ? (datesAdsets.get(b.adset_id)?.fin ?? null) : null),
        devise: c.compte.devise,
        compte: c.compte.id,
        chiffres: ch && devise(c.compte.devise, ch),
        creatif: niveau === 'ad' ? { genre: (b.genre === 'video' ? 'video' : b.genre === 'image' ? 'image' : '') as 'video' | 'image' | '', vignette: b.vignette ?? '', largeur: b.largeur ?? null, hauteur: b.hauteur ?? null } : null,
      }
    })
    .sort((a, b) => Number(b.etat === 'ACTIVE') - Number(a.etat === 'ACTIVE') || (b.chiffres?.depense ?? 0) - (a.chiffres?.depense ?? 0))
}
// Un compte en dollars n'a pas besoin de taux.
const devise = (d: string, c: ChiffresPeriode): ChiffresPeriode => (d === 'USD' ? { ...c, dollars: c.depense } : c)
