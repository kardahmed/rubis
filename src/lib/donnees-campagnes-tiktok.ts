import { nomBudget } from './budgets'
import { listerToutesCampagnes } from './donnees'
import type { PlanRelie } from './donnees-campagnes-meta'
import { createClient } from './supabase/server'
import type { TotauxTiktok } from './tiktok-libelles'

// Une campagne lue chez TikTok, comme une campagne de Meta : ses chiffres cumulés, ses ad sets, ses pubs, et la campagne du
// plan qui lui est reliée. Tout passe par le compte connecté : la base ne rend que mes lignes.

export type CompteDeTiktok = { id: string; nom: string; devise: string }
export type PlanRelieTiktok = PlanRelie & { objectif: string }
export type CampagneTiktok = {
  id: string
  compte_id: string
  nom: string
  objectif: string
  etat: string
  statut: string
  compte: CompteDeTiktok
  totaux: TotauxTiktok | null
  plan: PlanRelieTiktok | null
}
export type AdGroupTiktok = { id: string; nom: string; etat: string; statut: string; totaux: TotauxTiktok | null }
export type AdTiktok = { id: string; adgroup_id: string; nom: string; etat: string; statut: string; totaux: TotauxTiktok | null }

const CHAMPS = 'niveau,id,depense,impressions,couverture,clics,lectures,vues_2s,vues_6s,jaime,commentaires,partages,visites_profil,conversions'
type LigneTotaux = { niveau: string; id: string } & Record<Exclude<keyof TotauxTiktok, 'dollars'>, number | string>

// Une liste d'identifiants trop longue ne tient pas dans une adresse : elle se demande par paquets.
const paquets = <T,>(liste: T[], taille = 150) => Array.from({ length: Math.ceil(liste.length / taille) }, (_, i) => liste.slice(i * taille, (i + 1) * taille))

// Une campagne de TikTok, avec ses ad sets et ses pubs. Null si elle n'est pas (ou plus) à moi.
export async function lireCampagneTiktok(id: string): Promise<{ campagne: CampagneTiktok; adgroups: AdGroupTiktok[]; ads: AdTiktok[]; aRelier: PlanRelie[] } | null> {
  const supabase = await createClient()
  const { data: brute, error } = await supabase.from('tiktok_campagnes').select('id,compte_id,nom,objectif,etat,statut').eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture de la campagne de TikTok : ${error.message}`)
  if (!brute) return null
  const c = brute as Omit<CampagneTiktok, 'compte' | 'totaux' | 'plan'>
  const [compte, adgroups, ads, campagnes] = await Promise.all([
    supabase.from('tiktok_comptes').select('id,nom,devise,compte_pub_id').eq('id', c.compte_id).maybeSingle(),
    supabase.from('tiktok_adgroups').select('id,nom,etat,statut').eq('campagne_id', id).order('id'),
    supabase.from('tiktok_ads').select('id,adgroup_id,nom,etat,statut').eq('campagne_id', id).order('id'),
    listerToutesCampagnes(),
  ])
  if (compte.error || !compte.data) return null
  if (adgroups.error) throw new Error(`Lecture des ad sets de TikTok : ${adgroups.error.message}`)
  if (ads.error) throw new Error(`Lecture des pubs de TikTok : ${ads.error.message}`)
  const duCompte = compte.data as CompteDeTiktok & { compte_pub_id: string | null }
  const lesAdgroups = (adgroups.data ?? []) as Omit<AdGroupTiktok, 'totaux'>[]
  const lesAds = (ads.data ?? []) as Omit<AdTiktok, 'totaux'>[]

  // Hors dollar, le dépensé se convertit au taux du compte pub de Rubis relié, comme pour relier les campagnes.
  let taux: number | null = null
  if (duCompte.devise && duCompte.devise !== 'USD' && duCompte.compte_pub_id) {
    const { data: k } = await supabase.from('comptes_pub').select('taux_dollar').eq('id', duCompte.compte_pub_id).maybeSingle()
    const t = Number((k as { taux_dollar: number | null } | null)?.taux_dollar ?? 0)
    taux = t > 0 ? t : null
  }
  const versTotaux = (l: LigneTotaux): TotauxTiktok => {
    const n = (k: Exclude<keyof TotauxTiktok, 'dollars'>) => Number(l[k] ?? 0)
    const depense = n('depense')
    return {
      depense,
      dollars: duCompte.devise === 'USD' ? depense : taux ? depense / taux : null,
      impressions: n('impressions'),
      couverture: n('couverture'),
      clics: n('clics'),
      lectures: n('lectures'),
      vues_2s: n('vues_2s'),
      vues_6s: n('vues_6s'),
      jaime: n('jaime'),
      commentaires: n('commentaires'),
      partages: n('partages'),
      visites_profil: n('visites_profil'),
      conversions: n('conversions'),
    }
  }

  // Les chiffres de la campagne, de ses ad sets et de ses pubs.
  const lus = await Promise.all(
    paquets([id, ...lesAdgroups.map((s) => s.id), ...lesAds.map((a) => a.id)]).map((ids) => supabase.from('tiktok_totaux').select(CHAMPS).eq('compte_id', c.compte_id).in('id', ids)),
  )
  const chiffres = new Map<string, TotauxTiktok>()
  for (const { data, error: e } of lus) {
    if (e) throw new Error(`Lecture des chiffres de TikTok : ${e.message}`)
    for (const l of (data ?? []) as unknown as LigneTotaux[]) chiffres.set(`${l.niveau}:${l.id}`, versTotaux(l))
  }

  const versPlan = (p: (typeof campagnes)[number]): PlanRelie => ({ id: p.id, nom: p.nom, budget_id: p.budget.id, budget_nom: nomBudget(p.budget), client_id: p.budget.client_id, client_nom: p.client_nom })
  const relie = campagnes.find((p) => p.tiktok_campagne_id === id)
  // Ce qui peut se relier : les campagnes TikTok du plan qui ne sont reliées à aucune campagne de TikTok, celles du compte pub relié d'abord.
  const aRelier = campagnes
    .filter((p) => p.plateforme === 'TikTok' && !p.tiktok_campagne_id)
    .sort((a, b) => Number(b.compte_id === duCompte.compte_pub_id) - Number(a.compte_id === duCompte.compte_pub_id) || a.client_nom.localeCompare(b.client_nom) || a.nom.localeCompare(b.nom))
    .map(versPlan)
  const parDepense = <T extends { nom: string; totaux: TotauxTiktok | null }>(a: T, b: T) => (b.totaux?.depense ?? 0) - (a.totaux?.depense ?? 0) || a.nom.localeCompare(b.nom)
  return {
    campagne: {
      ...c,
      compte: { id: duCompte.id, nom: duCompte.nom, devise: duCompte.devise },
      totaux: chiffres.get(`campagne:${id}`) ?? null,
      plan: relie ? { ...versPlan(relie), objectif: relie.objectif } : null,
    },
    adgroups: lesAdgroups.map((s) => ({ ...s, totaux: chiffres.get(`adgroup:${s.id}`) ?? null })).sort(parDepense),
    ads: lesAds.map((a) => ({ ...a, totaux: chiffres.get(`ad:${a.id}`) ?? null })).sort(parDepense),
    aRelier,
  }
}
