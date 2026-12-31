import { nomBudget } from './budgets'
import { aujourdhui } from './calculs'
import { campagnesDeLaLlc } from './campagnes-llc'
import { listerToutesCampagnes } from './donnees'
import { finPassee } from './meta-libelles'
import { createClient } from './supabase/server'

// Les campagnes lues chez Meta, avec leurs chiffres cumulés et la campagne du plan qui leur est reliée.
// Tout passe par le compte connecté : la base ne rend que mes lignes.

export type TotauxMeta = {
  depense: number
  impressions: number
  couverture: number
  clics: number
  clics_lien: number
  resultats: number | null
  resultat_type: string
  // Le dépensé en dollars, chaque jour au taux de son jour. Vide tant qu'un jour n'a pas de taux.
  dollars: number | null
}
export type CompteDeMeta = { id: string; nom: string; devise: string }
// La campagne du plan reliée à une campagne de Meta : de quoi la nommer et y aller.
export type PlanRelie = { id: string; nom: string; budget_id: string; budget_nom: string; client_id: string; client_nom: string }
export type CampagneMeta = {
  id: string
  compte_id: string
  nom: string
  objectif: string
  etat: string
  debut: string | null
  fin: string | null
  cree_le: string | null
  compte: CompteDeMeta
  totaux: TotauxMeta | null
  plan: PlanRelie | null
  // Au moins une de ses pubs peut tourner : la pub, son ad set et la campagne sont allumés, et l'ad set n'a pas dépassé sa date de fin.
  diffuse: boolean
}
export type AdSetMeta = { id: string; campagne_id: string; nom: string; etat: string; but: string; destination: string; fin: string | null; totaux: TotauxMeta | null }
export type AdMeta = { id: string; adset_id: string; nom: string; etat: string; totaux: TotauxMeta | null }

type LigneTotaux = Omit<TotauxMeta, 'dollars'> & { id: string }
const TOTAUX = 'id,depense,impressions,couverture,clics,clics_lien,resultats,resultat_type'
const versTotaux = (t: Omit<LigneTotaux, 'dollars'>): TotauxMeta => ({
  depense: Number(t.depense),
  impressions: Number(t.impressions),
  couverture: Number(t.couverture),
  clics: Number(t.clics),
  clics_lien: Number(t.clics_lien),
  resultats: t.resultats === null ? null : Number(t.resultats),
  resultat_type: t.resultat_type,
  dollars: null,
})
// Meta rend parfois une date de début au 31/12/1969 : elle ne veut rien dire.
const dateUtile = (instant: string | null) => (instant && instant >= '2004-01-01' ? instant : null)

// La base rend mille lignes au plus par demande : une liste se lit page par page, jusqu'à la dernière.
async function toutes<T>(quoi: string, page: (de: number, a: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const lignes: T[] = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await page(de, de + 999)
    if (error) throw new Error(`${quoi} : ${error.message}`)
    const lues = (data ?? []) as T[]
    lignes.push(...lues)
    if (lues.length < 1000) return lignes
  }
}
// Une liste d'identifiants trop longue ne tient pas dans une adresse : elle se demande par paquets.
const paquets = <T,>(liste: T[], taille = 150) => Array.from({ length: Math.ceil(liste.length / taille) }, (_, i) => liste.slice(i * taille, (i + 1) * taille))

// Le dépensé en dollars, par pub, puis additionné par ad set et par campagne (vue meta_dollars_ads).
type LigneDollars = { campagne_id: string; adset_id: string; ad_id: string; depense: number; dollars: number | null; jours_sans_taux: number }
type Cumul = { depense: number; dollars: number; manque: boolean }
async function dollarsParNiveau(supabase: Awaited<ReturnType<typeof createClient>>, filtre: { comptes?: string[]; campagne?: string; campagnes?: string[] }) {
  const lire = (choix: string[] | null) =>
    toutes<LigneDollars>('Lecture des dépenses en dollars', (de, a) => {
      const q = supabase.from('meta_dollars_ads').select('campagne_id,adset_id,ad_id,depense,dollars,jours_sans_taux')
      return (choix ? q.in('campagne_id', choix) : filtre.campagne ? q.eq('campagne_id', filtre.campagne) : q.in('compte_id', filtre.comptes ?? [])).order('ad_id').range(de, a)
    })
  const lignes = filtre.campagnes ? (await Promise.all(paquets(filtre.campagnes).map(lire))).flat() : await lire(null)
  const cumuls = new Map<string, Cumul>()
  const ajouter = (cle: string, l: LigneDollars) => {
    const c = cumuls.get(cle) ?? { depense: 0, dollars: 0, manque: false }
    c.depense += Number(l.depense)
    c.dollars += Number(l.dollars ?? 0)
    c.manque ||= l.dollars === null || Number(l.jours_sans_taux) > 0
    cumuls.set(cle, c)
  }
  for (const l of lignes) {
    ajouter(`campagne:${l.campagne_id}`, l)
    ajouter(`adset:${l.adset_id}`, l)
    ajouter(`ad:${l.ad_id}`, l)
  }
  return cumuls
}
// Les dollars ne s'affichent que si tous les jours ont un taux et que les jours lus couvrent bien le total de Meta.
const avecDollars = (t: TotauxMeta | null, c: Cumul | undefined): TotauxMeta | null => {
  if (!t) return null
  const juste = !!c && !c.manque && Math.abs(c.depense - t.depense) <= Math.max(1, t.depense * 0.01)
  return { ...t, dollars: juste && c ? c.dollars : null }
}

// Les campagnes du plan déjà reliées, par campagne de Meta.
async function plansRelies() {
  const campagnes = await listerToutesCampagnes()
  const relies = new Map<string, PlanRelie>()
  for (const c of campagnes) {
    if (!c.meta_campagne_id) continue
    relies.set(c.meta_campagne_id, { id: c.id, nom: c.nom, budget_id: c.budget.id, budget_nom: nomBudget(c.budget), client_id: c.budget.client_id, client_nom: c.client_nom })
  }
  return { campagnes, relies }
}

// Toutes les campagnes des comptes que Rubis lit, la plus dépensière d'abord.
export async function listerCampagnesMeta(): Promise<CampagneMeta[]> {
  const supabase = await createClient()
  const { data: comptes, error: e1 } = await supabase.from('meta_comptes').select('id,nom,devise').eq('lu', true)
  if (e1) throw new Error(`Lecture des comptes pub de Meta : ${e1.message}`)
  const lus = new Map((comptes as CompteDeMeta[]).map((c) => [c.id, c]))
  if (lus.size === 0) return []
  const ids = [...lus.keys()]
  const [toutesLues, totaux, allumees, { relies }, dollars, llc] = await Promise.all([
    toutes<Omit<CampagneMeta, 'compte' | 'totaux' | 'plan' | 'diffuse'>>('Lecture des campagnes de Meta', (de, a) =>
      supabase.from('meta_campagnes').select('id,compte_id,nom,objectif,etat,debut,fin,cree_le').in('compte_id', ids).order('id').range(de, a),
    ),
    toutes<LigneTotaux>('Lecture des chiffres de Meta', (de, a) => supabase.from('meta_totaux').select(TOTAUX).eq('niveau', 'campagne').in('compte_id', ids).order('id').range(de, a)),
    toutes<{ campagne_id: string; adset_id: string }>('Lecture des pubs de Meta', (de, a) => supabase.from('meta_ads').select('id,campagne_id,adset_id').eq('etat', 'ACTIVE').in('compte_id', ids).order('id').range(de, a)),
    plansRelies(),
    dollarsParNiveau(supabase, { comptes: ids }),
    campagnesDeLaLlc(),
  ])
  // Celles d'un client de la LLC (30/12/2026) ne comptent que dans la LLC : aucun écran de l'auto-entreprise ne les montre.
  const campagnes = toutesLues.filter((c) => !llc.has(c.id))
  // Les ad sets des pubs allumées : une date de fin passée les arrête, même si Meta les dit encore actifs.
  const finDe = new Map<string, string | null>()
  for (const paquet of paquets([...new Set(allumees.map((a) => a.adset_id))])) {
    const { data, error } = await supabase.from('meta_adsets').select('id,fin').in('id', paquet)
    if (error) throw new Error(`Lecture des ad sets de Meta : ${error.message}`)
    for (const s of data as { id: string; fin: string | null }[]) finDe.set(s.id, dateUtile(s.fin))
  }
  const jour = aujourdhui()
  const diffusent = new Set(allumees.filter((a) => !finPassee(finDe.get(a.adset_id) ?? null, jour)).map((a) => a.campagne_id))
  const parId = new Map(totaux.map((t) => [t.id, versTotaux(t)]))
  return campagnes
    .flatMap((c) => {
      const compte = lus.get(c.compte_id)
      return compte ? [{ ...c, debut: dateUtile(c.debut), fin: dateUtile(c.fin), compte, totaux: avecDollars(parId.get(c.id) ?? null, dollars.get(`campagne:${c.id}`)), plan: relies.get(c.id) ?? null, diffuse: c.etat === 'ACTIVE' && diffusent.has(c.id) }] : []
    })
    .sort((a, b) => (b.totaux?.depense ?? 0) - (a.totaux?.depense ?? 0) || a.nom.localeCompare(b.nom))
}

// Des campagnes de Meta choisies (celles d'un client de la LLC, 30/12/2026), avec leurs chiffres depuis leur création et leurs dollars.
export async function lireCampagnesMetaParIds(ids: string[]): Promise<CampagneMeta[]> {
  if (ids.length === 0) return []
  const supabase = await createClient()
  const lues: Omit<CampagneMeta, 'compte' | 'totaux' | 'plan' | 'diffuse'>[] = []
  const totaux: LigneTotaux[] = []
  for (const paquet of paquets(ids)) {
    const [c, t] = await Promise.all([
      supabase.from('meta_campagnes').select('id,compte_id,nom,objectif,etat,debut,fin,cree_le').in('id', paquet),
      supabase.from('meta_totaux').select(TOTAUX).eq('niveau', 'campagne').in('id', paquet),
    ])
    if (c.error) throw new Error(`Lecture des campagnes de Meta : ${c.error.message}`)
    if (t.error) throw new Error(`Lecture des chiffres de Meta : ${t.error.message}`)
    lues.push(...(c.data as typeof lues))
    totaux.push(...(t.data as LigneTotaux[]))
  }
  const comptesIds = [...new Set(lues.map((c) => c.compte_id))]
  const [{ data: comptes, error }, dollars] = await Promise.all([
    comptesIds.length ? supabase.from('meta_comptes').select('id,nom,devise').in('id', comptesIds) : Promise.resolve({ data: [], error: null }),
    dollarsParNiveau(supabase, { campagnes: ids }),
  ])
  if (error) throw new Error(`Lecture des comptes pub de Meta : ${error.message}`)
  const parCompte = new Map(((comptes ?? []) as CompteDeMeta[]).map((c) => [c.id, c]))
  const parId = new Map(totaux.map((t) => [t.id, versTotaux(t)]))
  return lues.flatMap((c) => {
    const compte = parCompte.get(c.compte_id)
    return compte ? [{ ...c, debut: dateUtile(c.debut), fin: dateUtile(c.fin), compte, totaux: avecDollars(parId.get(c.id) ?? null, dollars.get(`campagne:${c.id}`)), plan: null, diffuse: c.etat === 'ACTIVE' }] : []
  })
}

// Une campagne de Meta, avec ses ad sets et ses pubs. Null si elle n'est pas (ou plus) à moi.
export async function lireCampagneMeta(id: string): Promise<{ campagne: CampagneMeta; adsets: AdSetMeta[]; ads: AdMeta[]; aRelier: PlanRelie[] } | null> {
  const supabase = await createClient()
  const { data: brute, error } = await supabase.from('meta_campagnes').select('id,compte_id,nom,objectif,etat,debut,fin,cree_le').eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture de la campagne de Meta : ${error.message}`)
  if (!brute) return null
  const c = brute as Omit<CampagneMeta, 'compte' | 'totaux' | 'plan' | 'diffuse'>
  const [compte, adsets, ads, { campagnes, relies }, dollars] = await Promise.all([
    supabase.from('meta_comptes').select('id,nom,devise,compte_pub_id').eq('id', c.compte_id).maybeSingle(),
    toutes<Omit<AdSetMeta, 'totaux'>>('Lecture des ad sets de Meta', (de, a) => supabase.from('meta_adsets').select('id,campagne_id,nom,etat,but,destination,fin').eq('campagne_id', id).order('id').range(de, a)),
    toutes<Omit<AdMeta, 'totaux'>>('Lecture des pubs de Meta', (de, a) => supabase.from('meta_ads').select('id,adset_id,nom,etat').eq('campagne_id', id).order('id').range(de, a)),
    plansRelies(),
    dollarsParNiveau(supabase, { campagne: id }),
  ])
  if (compte.error || !compte.data) return null
  const duCompte = compte.data as CompteDeMeta & { compte_pub_id: string | null }
  // Les chiffres de la campagne, de ses ad sets et de ses pubs : un identifiant de Meta ne sert qu'à un seul niveau.
  const lus = await Promise.all(
    paquets([id, ...adsets.map((s) => s.id), ...ads.map((a) => a.id)]).map((ids) => supabase.from('meta_totaux').select(`niveau,${TOTAUX}`).eq('compte_id', c.compte_id).in('id', ids)),
  )
  const chiffres = new Map<string, TotauxMeta>()
  for (const { data, error: e } of lus) {
    if (e) throw new Error(`Lecture des chiffres de Meta : ${e.message}`)
    for (const t of data as (LigneTotaux & { niveau: string })[]) chiffres.set(`${t.niveau}:${t.id}`, avecDollars(versTotaux(t), dollars.get(`${t.niveau}:${t.id}`)) as TotauxMeta)
  }
  const jour = aujourdhui()
  const finDe = new Map(adsets.map((s) => [s.id, dateUtile(s.fin)]))
  const parDepense = <T extends { nom: string; totaux: TotauxMeta | null }>(a: T, b: T) => (b.totaux?.depense ?? 0) - (a.totaux?.depense ?? 0) || a.nom.localeCompare(b.nom)
  // Ce qui peut se relier : les campagnes Meta du plan qui ne sont reliées à aucune campagne de Meta, celles du compte pub relié d'abord.
  const aRelier = campagnes
    .filter((p) => p.plateforme === 'Meta' && !p.meta_campagne_id)
    .sort((a, b) => Number(b.compte_id === duCompte.compte_pub_id) - Number(a.compte_id === duCompte.compte_pub_id) || a.client_nom.localeCompare(b.client_nom) || a.nom.localeCompare(b.nom))
    .map((p) => ({ id: p.id, nom: p.nom, budget_id: p.budget.id, budget_nom: nomBudget(p.budget), client_id: p.budget.client_id, client_nom: p.client_nom }))
  return {
    campagne: {
      ...c,
      debut: dateUtile(c.debut),
      fin: dateUtile(c.fin),
      compte: { id: duCompte.id, nom: duCompte.nom, devise: duCompte.devise },
      totaux: chiffres.get(`campagne:${id}`) ?? null,
      plan: relies.get(id) ?? null,
      diffuse: c.etat === 'ACTIVE' && ads.some((a) => a.etat === 'ACTIVE' && !finPassee(finDe.get(a.adset_id) ?? null, jour)),
    },
    adsets: adsets.map((s) => ({ ...s, fin: dateUtile(s.fin), totaux: chiffres.get(`adset:${s.id}`) ?? null })).sort(parDepense),
    ads: ads.map((a) => ({ ...a, totaux: chiffres.get(`ad:${a.id}`) ?? null })).sort(parDepense),
    aRelier,
  }
}
