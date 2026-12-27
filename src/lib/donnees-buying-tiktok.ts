import { listerToutesCampagnes, type CampagneSuivie } from './donnees'
import { toutes } from './donnees-buying'
import type { CompteDeTiktok } from './donnees-campagnes-tiktok'
import type { Periode } from './periodes'
import { createClient } from './supabase/server'
import { diffusionTiktok } from './tiktok-envoi'

// Media buying, onglet TikTok (maquette validée le 24/12/2026) : tout ce qui est chez TikTok, comme l'onglet Meta, avec la
// campagne du plan qui lui est attribuée et les chiffres sur la période choisie. Tout passe par le compte connecté.

// Les chiffres d'une ligne sur la période. La couverture ne s'additionne pas jour après jour : connue seulement depuis le début.
export type ChiffresTiktokPeriode = {
  depense: number
  // En dollars : le compte est en dollars, ou son compte pub de Rubis a un taux. Vide sinon.
  dollars: number | null
  impressions: number
  couverture: number | null
  clics: number
  lectures: number
  vues_2s: number
  vues_6s: number
  // Les seuils de la vidéo et les abonnés gagnés (lot E, colonnes au choix, maquette validée le 25/12/2026).
  p25: number
  p50: number
  p75: number
  p100: number
  jaime: number
  commentaires: number
  partages: number
  abonnes: number
  visites_profil: number
  conversions: number
}
export type CampagneTiktokLue = {
  id: string
  compte: CompteDeTiktok
  nom: string
  objectif: string
  etat: string
  statut: string
  budget: number | null
  mode_budget: string
  cree_le: string | null
}
export type LigneTiktok = {
  id: string
  tiktok: CampagneTiktokLue
  plan: CampagneSuivie | null
  chiffres: ChiffresTiktokPeriode | null
  statut: 'brouillon' | 'active' | 'pause' | 'terminee'
  // Attribuée à moi : comptée en dépense, jamais facturée.
  interne: boolean
  // Rattachée à un client sans bon de commande : chez lui, sans montant ni plan.
  rattache: { client_id: string; client_nom: string } | null
}
export type LigneNiveauTiktok = {
  id: string
  nom: string
  etat: string
  statut: string
  campagne: { id: string; nom: string }
  adgroup: { id: string; nom: string } | null
  devise: string
  chiffres: ChiffresTiktokPeriode | null
  // Le calendrier de l'ad set (celui de son ad set, pour une pub) : colonnes Début et Fin. Sans fin : il continue.
  debut: string | null
  fin: string | null
}

export const CHIFFRES_TIKTOK = ['depense', 'impressions', 'clics', 'lectures', 'vues_2s', 'vues_6s', 'p25', 'p50', 'p75', 'p100', 'jaime', 'commentaires', 'partages', 'abonnes', 'visites_profil', 'conversions'] as const
const CHIFFRES = CHIFFRES_TIKTOK
type Somme = Record<(typeof CHIFFRES)[number], number>
const vide = (): Somme => Object.fromEntries(CHIFFRES.map((k) => [k, 0])) as Somme
const lire = (l: Record<string, unknown>): Somme => Object.fromEntries(CHIFFRES.map((k) => [k, Number(l[k] ?? 0)])) as Somme
// Une liste d'identifiants trop longue ne tient pas dans une adresse : elle se demande par paquets.
const paquets = <T,>(liste: T[], taille = 150) => Array.from({ length: Math.ceil(liste.length / taille) }, (_, i) => liste.slice(i * taille, (i + 1) * taille))
// Supprimée chez TikTok (envoyée par Rubis, puis supprimée en brouillon) : sans dépense, elle ne se montre pas.
export const supprimeeTiktok = (x: { etat: string; statut: string }) => x.etat === 'DELETE' || x.statut.toUpperCase().includes('DELETE')

// Les comptes de TikTok que Rubis lit, et le taux en dollars de ceux qui ne sont pas en dollars (celui du compte pub relié).
async function comptesLus() {
  const supabase = await createClient()
  const { data, error } = await supabase.from('tiktok_comptes').select('id,nom,devise,compte_pub_id').eq('lu', true)
  if (error) throw new Error(`Lecture des comptes pub de TikTok : ${error.message}`)
  const comptes = (data ?? []) as (CompteDeTiktok & { compte_pub_id: string | null })[]
  const pubs = [...new Set(comptes.filter((c) => c.devise && c.devise !== 'USD' && c.compte_pub_id).map((c) => c.compte_pub_id as string))]
  const taux = new Map<string, number>()
  if (pubs.length) {
    const { data: t } = await supabase.from('comptes_pub').select('id,taux_dollar').in('id', pubs)
    for (const x of (t ?? []) as { id: string; taux_dollar: number | null }[]) if (Number(x.taux_dollar) > 0) taux.set(x.id, Number(x.taux_dollar))
  }
  const dollarsDe = new Map(comptes.map((c) => [c.id, (n: number) => (c.devise === 'USD' ? n : c.compte_pub_id && taux.has(c.compte_pub_id) ? n / taux.get(c.compte_pub_id)! : null)]))
  return { comptes: new Map(comptes.map((c) => [c.id, { id: c.id, nom: c.nom, devise: c.devise }])), dollarsDe }
}

const versChiffres = (s: Somme, couverture: number | null, enDollars: ((n: number) => number | null) | undefined): ChiffresTiktokPeriode => ({ ...s, couverture, dollars: enDollars ? enDollars(s.depense) : null })

// Les chiffres jour par jour d'une période, additionnés par campagne, par ad group ou par pub.
async function sommesSurPeriode(comptes: string[], periode: Periode, cle: 'campagne_id' | 'adgroup_id' | 'ad_id', campagnes?: string[]) {
  const supabase = await createClient()
  const sommes = new Map<string, Somme & { compte_id: string }>()
  if (!periode.depuis || comptes.length === 0) return sommes
  const jours = await toutes<Record<string, unknown> & { compte_id: string; campagne_id: string; adgroup_id: string; ad_id: string }>('Lecture des chiffres de TikTok par jour', (de, a) => {
    const q = supabase.from('tiktok_jours').select(`ad_id,adgroup_id,campagne_id,compte_id,${CHIFFRES.join(',')}`).in('compte_id', comptes).gte('jour', periode.depuis!).lte('jour', periode.jusqua)
    return (campagnes ? q.in('campagne_id', campagnes) : q).order('ad_id').order('jour').range(de, a)
  })
  for (const j of jours) {
    const s = sommes.get(j[cle]) ?? { ...vide(), compte_id: j.compte_id }
    const l = lire(j)
    for (const k of CHIFFRES) s[k] += l[k]
    sommes.set(j[cle], s)
  }
  return sommes
}

// Toutes les campagnes de TikTok des comptes lus, avec leur campagne du plan, leur attribution et leurs chiffres.
export async function lireBuyingTiktok(periode: Periode): Promise<LigneTiktok[]> {
  const supabase = await createClient()
  const { comptes, dollarsDe } = await comptesLus()
  const ids = [...comptes.keys()]
  if (ids.length === 0) return []
  const [campagnes, totaux, plans, internes, rattaches, surPeriode] = await Promise.all([
    toutes<Omit<CampagneTiktokLue, 'compte'> & { compte_id: string }>('Lecture des campagnes de TikTok', (de, a) =>
      supabase.from('tiktok_campagnes').select('id,compte_id,nom,objectif,etat,statut,budget,mode_budget,cree_le').in('compte_id', ids).order('id').range(de, a),
    ),
    toutes<Record<string, unknown> & { id: string; compte_id: string; couverture: number }>('Lecture des chiffres de TikTok', (de, a) =>
      supabase.from('tiktok_totaux').select(`id,compte_id,couverture,${CHIFFRES.join(',')}`).eq('niveau', 'campagne').in('compte_id', ids).order('id').range(de, a),
    ),
    listerToutesCampagnes(),
    // Tant que la table n'existe pas, aucune n'est interne ni rattachée.
    supabase.from('tiktok_internes').select('tiktok_campagne_id').then((r) => new Set(((r.data ?? []) as { tiktok_campagne_id: string }[]).map((x) => x.tiktok_campagne_id))),
    supabase
      .from('tiktok_clients')
      .select('tiktok_campagne_id,client_id,clients(nom)')
      .then((r) => {
        const lues = (r.data ?? []) as unknown as { tiktok_campagne_id: string; client_id: string; clients: { nom: string } | { nom: string }[] | null }[]
        return new Map(lues.map((x) => [x.tiktok_campagne_id, { client_id: x.client_id, client_nom: (Array.isArray(x.clients) ? x.clients[0]?.nom : x.clients?.nom) ?? '' }]))
      }),
    sommesSurPeriode(ids, periode, 'campagne_id'),
  ])
  const total = new Map(totaux.map((t) => [t.id, t]))
  const planDe = new Map(plans.filter((p) => p.tiktok_campagne_id).map((p) => [p.tiktok_campagne_id as string, p]))
  const statutDe = (c: CampagneTiktokLue, p: CampagneSuivie | null): LigneTiktok['statut'] => {
    if (p && p.tiktok_envoyee_le && !p.tiktok_publiee_le) return 'brouillon'
    if (p?.etat === 'terminee') return 'terminee'
    const st = c.statut.toUpperCase()
    if (supprimeeTiktok(c) || /_DONE$|TIME_DONE/.test(st)) return 'terminee'
    if (c.etat === 'ENABLE' && !/DISABLE/.test(st)) return 'active'
    return 'pause'
  }
  const lignes: LigneTiktok[] = []
  for (const brute of campagnes) {
    const compte = comptes.get(brute.compte_id)
    if (!compte) continue
    const t = total.get(brute.id)
    if (supprimeeTiktok(brute) && !Number(t?.depense ?? 0)) continue
    const c: CampagneTiktokLue = { id: brute.id, compte, nom: brute.nom, objectif: brute.objectif, etat: brute.etat, statut: brute.statut, budget: brute.budget === null ? null : Number(brute.budget), mode_budget: brute.mode_budget, cree_le: brute.cree_le }
    const p = planDe.get(c.id) ?? null
    const enDollars = dollarsDe.get(compte.id)
    const chiffres = periode.depuis ? (surPeriode.has(c.id) ? versChiffres(surPeriode.get(c.id)!, null, enDollars) : null) : t ? versChiffres(lire(t), Number(t.couverture), enDollars) : null
    const rattache = p ? null : (rattaches.get(c.id) ?? null)
    lignes.push({ id: c.id, tiktok: c, plan: p, chiffres, statut: statutDe(c, p), interne: !p && !rattache && internes.has(c.id), rattache })
  }
  // Les actives toujours en premier (demandé le 27/12/2026), puis les brouillons, en pause et terminées ; la plus grosse dépense d'abord.
  const rang = { active: 0, brouillon: 1, pause: 2, terminee: 3 }
  return lignes.sort((a, b) => rang[a.statut] - rang[b.statut] || (b.chiffres?.dollars ?? b.chiffres?.depense ?? 0) - (a.chiffres?.dollars ?? a.chiffres?.depense ?? 0))
}

// Onglets Ad sets et Ads : les ad groups ou les pubs des campagnes affichées, avec leurs chiffres sur la période.
export async function lireNiveauTiktok(niveau: 'adgroup' | 'ad', campagnes: LigneTiktok[], periode: Periode): Promise<LigneNiveauTiktok[]> {
  if (campagnes.length === 0) return []
  const supabase = await createClient()
  const { dollarsDe } = await comptesLus()
  const parId = new Map(campagnes.map((l) => [l.id, l]))
  const table = niveau === 'adgroup' ? 'tiktok_adgroups' : 'tiktok_ads'
  const champs = niveau === 'adgroup' ? 'id,compte_id,campagne_id,nom,etat,statut,debut,fin' : 'id,compte_id,campagne_id,adgroup_id,nom,etat,statut'
  const lus: { id: string; compte_id: string; campagne_id: string; adgroup_id?: string; nom: string; etat: string; statut: string; debut?: string | null; fin?: string | null }[] = []
  for (const paquet of paquets([...parId.keys()])) {
    const r = await toutes<(typeof lus)[number]>(`Lecture des ${niveau === 'adgroup' ? 'ad sets' : 'pubs'} de TikTok`, (de, a) => supabase.from(table).select(champs).in('campagne_id', paquet).order('id').range(de, a))
    lus.push(...r)
  }
  const visibles = lus.filter((x) => !(supprimeeTiktok(x) && parId.get(x.campagne_id)?.statut !== 'terminee'))
  // Le nom et le calendrier des ad groups des pubs.
  const adgroupsDesPubs = new Map<string, { nom: string; debut: string | null; fin: string | null }>()
  if (niveau === 'ad') {
    for (const paquet of paquets([...new Set(visibles.map((x) => x.adgroup_id ?? ''))].filter(Boolean))) {
      const { data } = await supabase.from('tiktok_adgroups').select('id,nom,debut,fin').in('id', paquet)
      for (const g of (data ?? []) as { id: string; nom: string; debut: string | null; fin: string | null }[]) adgroupsDesPubs.set(g.id, { nom: g.nom, debut: g.debut, fin: g.fin })
    }
  }
  const chiffres = new Map<string, ChiffresTiktokPeriode>()
  if (periode.depuis) {
    const sommes = await sommesSurPeriode([...new Set(visibles.map((x) => x.compte_id))], periode, niveau === 'adgroup' ? 'adgroup_id' : 'ad_id', [...parId.keys()])
    for (const [id, s] of sommes) chiffres.set(id, versChiffres(s, null, dollarsDe.get(s.compte_id)))
  } else {
    for (const paquet of paquets(visibles.map((x) => x.id))) {
      const { data, error } = await supabase.from('tiktok_totaux').select(`id,compte_id,couverture,${CHIFFRES.join(',')}`).eq('niveau', niveau).in('id', paquet)
      if (error) throw new Error(`Lecture des chiffres de TikTok : ${error.message}`)
      for (const t of (data ?? []) as unknown as (Record<string, unknown> & { id: string; compte_id: string; couverture: number })[]) chiffres.set(t.id, versChiffres(lire(t), Number(t.couverture), dollarsDe.get(t.compte_id)))
    }
  }
  return visibles
    .map((x) => {
      const c = parId.get(x.campagne_id)!
      const g = x.adgroup_id ? adgroupsDesPubs.get(x.adgroup_id) : undefined
      return {
        id: x.id,
        nom: x.nom,
        etat: x.etat,
        statut: x.statut,
        campagne: { id: c.id, nom: c.tiktok.nom },
        adgroup: x.adgroup_id ? { id: x.adgroup_id, nom: g?.nom ?? '' } : null,
        devise: c.tiktok.compte.devise,
        chiffres: chiffres.get(x.id) ?? null,
        debut: (niveau === 'adgroup' ? x.debut : g?.debut) ?? null,
        fin: (niveau === 'adgroup' ? x.fin : g?.fin) ?? null,
      }
    })
    // Ce qui diffuse d'abord (demandé le 27/12/2026), puis la plus grosse dépense.
    .sort((a, b) => Number(diffusionTiktok(b).ton === 'ok') - Number(diffusionTiktok(a).ton === 'ok') || (b.chiffres?.dollars ?? b.chiffres?.depense ?? 0) - (a.chiffres?.dollars ?? a.chiffres?.depense ?? 0) || a.nom.localeCompare(b.nom))
}

// Le calendrier des campagnes (colonnes Début et Fin, lot E) : chez TikTok, il est sur leurs ad sets. Le début : le plus tôt ;
// la fin : la plus tard, et aucune dès qu'un ad set continue. Les ad sets supprimés ne comptent pas.
export async function lireDatesCampagnesTiktok(ids: string[]): Promise<Map<string, { debut: string | null; fin: string | null }>> {
  const dates = new Map<string, { debut: string | null; fin: string | null; continue: boolean }>()
  if (ids.length === 0) return new Map()
  const supabase = await createClient()
  for (const paquet of paquets(ids)) {
    const lus = await toutes<{ campagne_id: string; debut: string | null; fin: string | null; etat: string; statut: string }>('Lecture du calendrier des ad sets de TikTok', (de, a) =>
      supabase.from('tiktok_adgroups').select('id,campagne_id,debut,fin,etat,statut').in('campagne_id', paquet).order('id').range(de, a),
    )
    for (const g of lus) {
      if (supprimeeTiktok(g)) continue
      const d = dates.get(g.campagne_id) ?? { debut: null, fin: null, continue: false }
      if (g.debut && (!d.debut || g.debut < d.debut)) d.debut = g.debut
      if (!g.fin) d.continue = true
      else if (!d.fin || g.fin > d.fin) d.fin = g.fin
      dates.set(g.campagne_id, d)
    }
  }
  return new Map([...dates].map(([id, d]) => [id, { debut: d.debut, fin: d.continue ? null : d.fin }]))
}

// Le nombre de campagnes de chaque onglet, sans tout relire (celui de l'onglet ouvert se compte sur sa liste).
// Pour la fiche d'un client : ses campagnes seules (attribuées à un de ses bons de commande, ou rattachées à lui).
export async function compterCampagnesTiktok(client = ''): Promise<number> {
  const supabase = await createClient()
  const { data: comptes } = await supabase.from('tiktok_comptes').select('id').eq('lu', true)
  const ids = ((comptes ?? []) as { id: string }[]).map((x) => x.id)
  if (ids.length === 0) return 0
  const [campagnes, totaux] = await Promise.all([
    toutes<{ id: string; etat: string; statut: string }>('Compte des campagnes de TikTok', (de, a) => supabase.from('tiktok_campagnes').select('id,etat,statut').in('compte_id', ids).order('id').range(de, a)),
    toutes<{ id: string; depense: number }>('Compte des campagnes de TikTok', (de, a) => supabase.from('tiktok_totaux').select('id,depense').eq('niveau', 'campagne').in('compte_id', ids).order('id').range(de, a)),
  ])
  const depense = new Map(totaux.map((t) => [t.id, Number(t.depense)]))
  let visibles = campagnes.filter((x) => !(supprimeeTiktok(x) && !(depense.get(x.id) ?? 0)))
  if (client) {
    const { data: budgets } = await supabase.from('budgets').select('id').eq('client_id', client)
    const ids = ((budgets ?? []) as { id: string }[]).map((b) => b.id)
    const [plans, rattachees] = await Promise.all([
      ids.length ? supabase.from('campagnes').select('tiktok_campagne_id').in('budget_id', ids).not('tiktok_campagne_id', 'is', null) : Promise.resolve({ data: [] }),
      supabase.from('tiktok_clients').select('tiktok_campagne_id').eq('client_id', client),
    ])
    const siennes = new Set([...((plans.data ?? []) as { tiktok_campagne_id: string }[]), ...((rattachees.data ?? []) as { tiktok_campagne_id: string }[])].map((x) => x.tiktok_campagne_id))
    visibles = visibles.filter((x) => siennes.has(x.id))
  }
  return visibles.length
}

// Le nombre de campagnes de l'onglet Meta, sans tout relire : celles des comptes de Meta lus (pour un client, celles de ses
// bons de commande et celles qui lui sont rattachées).
export async function compterCampagnesMeta(client = ''): Promise<number> {
  const supabase = await createClient()
  if (client) {
    const { data: budgets } = await supabase.from('budgets').select('id').eq('client_id', client)
    const ids = ((budgets ?? []) as { id: string }[]).map((b) => b.id)
    const [plans, rattachees] = await Promise.all([
      ids.length ? supabase.from('campagnes').select('id', { count: 'exact', head: true }).in('budget_id', ids).not('meta_campagne_id', 'is', null) : Promise.resolve({ count: 0 }),
      supabase.from('meta_clients').select('meta_campagne_id', { count: 'exact', head: true }).eq('client_id', client),
    ])
    return (plans.count ?? 0) + (rattachees.count ?? 0)
  }
  const { data: comptes } = await supabase.from('meta_comptes').select('id').eq('lu', true)
  const ids = ((comptes ?? []) as { id: string }[]).map((x) => x.id)
  if (ids.length === 0) return 0
  const { count } = await supabase.from('meta_campagnes').select('id', { count: 'exact', head: true }).in('compte_id', ids)
  return count ?? 0
}
