import { aujourdhui } from './calculs'
import { coutParResultat, diffusionMeta, enDollarsSiPossible, finPassee, repetition, resultatMeta } from './meta-libelles'
import { createClient } from './supabase/server'
import type { Campagne } from './types'

// Le plan média d'un bon de commande vu comme le gestionnaire de pubs : pour chaque campagne, ad set et ad déjà sur Meta,
// son état réel, son budget, ses chiffres cumulés. Les lignes pas encore sur Meta gardent les chiffres prévus de Rubis.

export type Diffusion = { label: string; ton: 'ok' | 'attention' | 'alerte' | 'neutre' | 'discret' }
export type ChiffresMeta = {
  allume: boolean
  diffusion: Diffusion
  resultats: number | null
  resultatsNom: string
  cout: { dit: string; dessous: string } | null
  budget: { dit: string; dessous: string } | null
  depense: { dit: string; dessous: string } | null
  impressions: number
  couverture: number
  repetition: number | null
  fin: string | null
  modifie: string | null
}
type Ligne = { id: string; statut: string; etat: string; budget_jour: number | null; budget_total: number | null; fin: string | null; modifie_le: string | null; compte_id: string; campagne_id?: string; adset_id?: string; nom: string }
type Total = { id: string; depense: number; impressions: number; couverture: number; resultats: number | null; resultat_type: string }

const budgetDit = (l: Ligne, devise: string) => {
  const n = l.budget_jour ? Number(l.budget_jour) / 100 : l.budget_total ? Number(l.budget_total) / 100 : null
  if (!n) return null
  return { dit: enDollarsSiPossible(n, devise, null).dit, dessous: l.budget_jour ? 'Quotidien' : 'Total' }
}

function chiffres(l: Ligne, t: Total | undefined, devise: string, dollars: number | null, masculin: boolean): ChiffresMeta {
  const jour = aujourdhui()
  const depense = t ? Number(t.depense) : 0
  return {
    allume: l.statut === 'ACTIVE',
    diffusion: diffusionMeta(l.etat || l.statut, { masculin, finie: finPassee(l.fin, jour) }),
    resultats: t?.resultats === null || t?.resultats === undefined ? null : Number(t.resultats),
    resultatsNom: resultatMeta(t?.resultat_type ?? ''),
    cout: t ? coutParResultat(depense, dollars, t.resultats === null ? null : Number(t.resultats), t.resultat_type, devise) : null,
    budget: budgetDit(l, devise),
    depense: t && depense > 0 ? enDollarsSiPossible(depense, devise, dollars) : null,
    impressions: t ? Number(t.impressions) : 0,
    couverture: t ? Number(t.couverture) : 0,
    repetition: t ? repetition(Number(t.impressions), Number(t.couverture)) : null,
    fin: l.fin,
    modifie: l.modifie_le,
  }
}

export type PlanMeta = {
  campagnes: Map<string, ChiffresMeta>
  adsets: Map<string, ChiffresMeta & { nom: string }>
  ads: Map<string, ChiffresMeta & { nom: string }>
}

// pubsEnDollars (pubs liées d'un projet, maquette validée le 22/12/2026) : chaque pub en dollars au taux de sa campagne,
// sa dépense en dollars sur sa dépense dans la devise du compte. Les autres écrans gardent la devise du compte pour les pubs.
export async function lirePlanMeta(campagnes: Campagne[], options: { pubsEnDollars?: boolean } = {}): Promise<PlanMeta> {
  const vide: PlanMeta = { campagnes: new Map(), adsets: new Map(), ads: new Map() }
  const ids = campagnes.map((c) => c.meta_campagne_id).filter((x): x is string => !!x)
  if (ids.length === 0) return vide
  const supabase = await createClient()
  const [camps, sets, pubs, comptes] = await Promise.all([
    supabase.from('meta_campagnes').select('id,nom,statut,etat,budget_jour,budget_total,fin,modifie_le,compte_id').in('id', ids),
    supabase.from('meta_adsets').select('id,nom,statut,etat,budget_jour,budget_total,fin,modifie_le,compte_id,campagne_id').in('campagne_id', ids),
    supabase.from('meta_ads').select('id,nom,statut,etat,modifie_le,compte_id,campagne_id,adset_id').in('campagne_id', ids),
    supabase.from('meta_comptes').select('id,devise'),
  ])
  const devises = new Map(((comptes.data ?? []) as { id: string; devise: string }[]).map((c) => [c.id, c.devise]))
  const lc = (camps.data ?? []) as Ligne[]
  const ls = (sets.data ?? []) as Ligne[]
  const la = ((pubs.data ?? []) as Omit<Ligne, 'budget_jour' | 'budget_total' | 'fin'>[]).map((x) => ({ ...x, budget_jour: null, budget_total: null, fin: null }))
  const tous = [...lc.map((x) => ['campagne', x.id] as const), ...ls.map((x) => ['adset', x.id] as const), ...la.map((x) => ['ad', x.id] as const)]
  const totaux = new Map<string, Total>()
  for (const niveau of ['campagne', 'adset', 'ad'] as const) {
    const liste = tous.filter(([n]) => n === niveau).map(([, id]) => id)
    for (let i = 0; i < liste.length; i += 150) {
      const { data } = await supabase.from('meta_totaux').select('id,depense,impressions,couverture,resultats,resultat_type').eq('niveau', niveau).in('id', liste.slice(i, i + 150))
      for (const t of (data ?? []) as Total[]) totaux.set(`${niveau}:${t.id}`, t)
    }
  }
  const usdDe = new Map(campagnes.filter((c) => c.meta_campagne_id && c.meta).map((c) => [c.meta_campagne_id!, c.meta!.depense_usd]))
  for (const l of lc) vide.campagnes.set(l.id, chiffres(l, totaux.get(`campagne:${l.id}`), devises.get(l.compte_id) ?? 'USD', usdDe.get(l.id) ?? null, false))
  for (const l of ls) vide.adsets.set(l.id, { ...chiffres(l, totaux.get(`adset:${l.id}`), devises.get(l.compte_id) ?? 'USD', null, true), nom: l.nom })
  const taux = new Map<string, number>()
  if (options.pubsEnDollars)
    for (const l of lc) {
      const usd = usdDe.get(l.id)
      const enDevise = Number(totaux.get(`campagne:${l.id}`)?.depense ?? 0)
      if (usd && enDevise > 0) taux.set(l.id, usd / enDevise)
    }
  for (const l of la) {
    const t = totaux.get(`ad:${l.id}`)
    const r = l.campagne_id ? taux.get(l.campagne_id) : undefined
    vide.ads.set(l.id, { ...chiffres(l, t, devises.get(l.compte_id) ?? 'USD', r !== undefined && t ? Number(t.depense) * r : null, false), nom: l.nom })
  }
  return vide
}
