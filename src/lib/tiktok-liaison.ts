import type { SupabaseClient } from '@supabase/supabase-js'
import { nomBudget } from './budgets'
import { createClient } from './supabase/server'
import type { Budget } from './types'

// Étape 2 (maquette validée le 21/12/2026) : relier chaque campagne TikTok entrée à la main à sa campagne chez TikTok.
// Reliée, elle prend ses chiffres chez TikTok à chaque lecture : ils remplacent ceux entrés à la main. Elle garde son budget
// et sa place dans le plan.

export type TotauxCampagneTiktok = {
  id: string
  compte_id: string
  depense: number
  impressions: number
  couverture: number
  clics: number
  lectures: number
  vues_2s: number
  vues_6s: number
  jaime: number
  commentaires: number
  partages: number
  visites_profil: number
  conversions: number
}
const CHAMPS_TOTAUX = 'id,compte_id,depense,impressions,couverture,clics,lectures,vues_2s,vues_6s,jaime,commentaires,partages,visites_profil,conversions'

// Le résultat d'une campagne de Rubis selon la performance de son objectif (« Notoriété · Couverture »), pris chez TikTok.
export function resultatTiktok(objectif: string, t: TotauxCampagneTiktok): { valeur: number; nom: string } {
  const perf = objectif.split(' · ')[1] ?? ''
  if (/couverture/i.test(perf)) return { valeur: t.couverture, nom: 'personnes touchées' }
  if (/impressions|mémorisation/i.test(perf)) return { valeur: t.impressions, nom: 'impressions' }
  if (/thruplay/i.test(perf)) return { valeur: t.vues_6s, nom: 'vues de 6 s' }
  if (/2 s/.test(perf)) return { valeur: t.vues_2s, nom: 'vues de 2 s' }
  if (/clics|page de destination/i.test(perf)) return { valeur: t.clics, nom: 'clics' }
  if (/profil/i.test(perf)) return { valeur: t.visites_profil, nom: 'visites du profil' }
  if (/interactions/i.test(perf)) return { valeur: t.jaime + t.commentaires + t.partages, nom: 'interactions' }
  return { valeur: t.conversions, nom: 'conversions' }
}

// Deux noms qui ne diffèrent que par les majuscules ou les espaces sont le même nom.
const meme = (a: string) => a.trim().replace(/\s+/g, ' ').toLowerCase()
const cents = (n: number) => Math.round(n * 100) / 100

type CampagneALier = {
  id: string
  budget_id: string
  ordre: number
  nom: string
  nom_plateforme: string
  objectif: string
  debut: string | null
  fin: string | null
  adsets: { ads: { depense_usd: number; resultat: number }[] }[]
}
export type TiktokTrouvee = { id: string; nom: string; depense_usd: number; resultat: { valeur: number; nom: string }; autres: string[] }
export type LigneLiaison = {
  id: string
  ordre: number
  nom: string
  objectif: string
  debut: string | null
  fin: string | null
  depense_usd: number
  resultat: number
  trouvee: TiktokTrouvee | null
  memeDepense: boolean
  change: boolean
}
export type GroupeLiaison = { budget_id: string; client: string; budget: string; genre: Budget['genre']; lignes: LigneLiaison[] }
export type ChoixTiktok = { id: string; nom: string; depense_usd: number }

const nombreFr = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n)).replace(/\u202f/g, ' ')

// Ce que la page « Relier les campagnes TikTok » propose : chaque campagne TikTok entrée à la main, la campagne du même nom
// chez TikTok quand Rubis la retrouve, et les campagnes de TikTok encore libres pour le menu « Choisir ».
export async function lireLiaisonsTiktok(): Promise<{ groupes: GroupeLiaison[]; libres: ChoixTiktok[] }> {
  const supabase = await createClient()
  const [a, b, c, d, e, f] = await Promise.all([
    supabase.from('campagnes').select('id,budget_id,ordre,nom,nom_plateforme,objectif,debut,fin,adsets(ads(depense_usd,resultat))').eq('plateforme', 'TikTok').is('tiktok_campagne_id', null),
    supabase.from('campagnes').select('tiktok_campagne_id').not('tiktok_campagne_id', 'is', null),
    supabase.from('tiktok_campagnes').select('id,compte_id,nom'),
    supabase.from('tiktok_totaux').select(CHAMPS_TOTAUX).eq('niveau', 'campagne'),
    supabase.from('tiktok_comptes').select('id,devise,compte_pub_id'),
    supabase.from('comptes_pub').select('id,taux_dollar'),
  ])
  for (const r of [a, b, c, d, e, f]) if (r.error) throw new Error(`Lecture des campagnes à relier : ${r.error.message}`)
  const aLier = (a.data ?? []) as unknown as CampagneALier[]
  const prises = new Set(((b.data ?? []) as { tiktok_campagne_id: string }[]).map((x) => x.tiktok_campagne_id))
  const totaux = new Map(((d.data ?? []) as TotauxCampagneTiktok[]).map((t) => [t.id, Object.fromEntries(Object.entries(t).map(([k, v]) => [k, k === 'id' || k === 'compte_id' ? v : Number(v)])) as TotauxCampagneTiktok]))
  // La dépense de TikTok est dans la devise du compte : hors dollar, elle se convertit au taux du compte pub de Rubis relié.
  const taux = new Map(((f.data ?? []) as { id: string; taux_dollar: number | null }[]).map((x) => [x.id, x.taux_dollar ? Number(x.taux_dollar) : null]))
  const comptes = new Map(((e.data ?? []) as { id: string; devise: string; compte_pub_id: string | null }[]).map((x) => [x.id, x]))
  const enDollars = (compte: string, montant: number) => {
    const k = comptes.get(compte)
    if (!k || k.devise === 'USD' || !k.devise) return montant
    const t = k.compte_pub_id ? taux.get(k.compte_pub_id) : null
    return t ? montant / t : montant
  }
  const tiktok = ((c.data ?? []) as { id: string; compte_id: string; nom: string }[]).filter((x) => !prises.has(x.id))
  const libres: ChoixTiktok[] = tiktok.map((x) => ({ id: x.id, nom: x.nom, depense_usd: cents(enDollars(x.compte_id, totaux.get(x.id)?.depense ?? 0)) })).sort((x, y) => x.nom.localeCompare(y.nom))

  const budgetsIds = [...new Set(aLier.map((x) => x.budget_id))]
  const { data: budgets } = budgetsIds.length ? await supabase.from('budgets').select('id,client_id,genre,numero,facture_numero').in('id', budgetsIds) : { data: [] }
  const lesBudgets = (budgets ?? []) as Pick<Budget, 'id' | 'client_id' | 'genre' | 'numero' | 'facture_numero'>[]
  const clientsIds = [...new Set(lesBudgets.map((x) => x.client_id))]
  const { data: clients } = clientsIds.length ? await supabase.from('clients').select('id,nom').in('id', clientsIds) : { data: [] }
  const nomClient = new Map(((clients ?? []) as { id: string; nom: string }[]).map((x) => [x.id, x.nom]))

  const dejaPrises = new Set<string>()
  const groupes = new Map<string, GroupeLiaison>()
  for (const k of [...aLier].sort((x, y) => x.ordre - y.ordre)) {
    const depense = cents(k.adsets.flatMap((s) => s.ads).reduce((n, x) => n + Number(x.depense_usd), 0))
    const resultat = k.adsets.flatMap((s) => s.ads).reduce((n, x) => n + Number(x.resultat), 0)
    // Même nom chez TikTok ; s'il y en a plusieurs, celle qui a la même dépense.
    const memes = tiktok.filter((x) => !dejaPrises.has(x.id) && meme(x.nom) === meme(k.nom_plateforme || k.nom))
    const choisie = memes.find((x) => Math.abs(enDollars(x.compte_id, totaux.get(x.id)?.depense ?? 0) - depense) <= 0.01) ?? (memes.length === 1 ? memes[0] : null)
    let trouvee: TiktokTrouvee | null = null
    if (choisie) {
      dejaPrises.add(choisie.id)
      const t = totaux.get(choisie.id) ?? ({ id: choisie.id, compte_id: choisie.compte_id, depense: 0, impressions: 0, couverture: 0, clics: 0, lectures: 0, vues_2s: 0, vues_6s: 0, jaime: 0, commentaires: 0, partages: 0, visites_profil: 0, conversions: 0 } as TotauxCampagneTiktok)
      const r = resultatTiktok(k.objectif, t)
      const autres = [r.nom !== 'impressions' && t.impressions ? `${nombreFr(t.impressions)} impressions` : '', r.nom !== 'personnes touchées' && t.couverture ? `${nombreFr(t.couverture)} personnes touchées` : '', r.nom !== 'clics' && t.clics ? `${nombreFr(t.clics)} clics` : ''].filter(Boolean)
      trouvee = { id: choisie.id, nom: choisie.nom, depense_usd: cents(enDollars(choisie.compte_id, t.depense)), resultat: r, autres }
    }
    const memeDepense = Boolean(trouvee && Math.abs(trouvee.depense_usd - depense) <= 0.01)
    const ligne: LigneLiaison = { id: k.id, ordre: k.ordre, nom: k.nom_plateforme || k.nom, objectif: k.objectif, debut: k.debut, fin: k.fin, depense_usd: depense, resultat, trouvee, memeDepense, change: Boolean(trouvee && trouvee.resultat.valeur !== resultat) }
    const b = lesBudgets.find((x) => x.id === k.budget_id)
    const g = groupes.get(k.budget_id) ?? { budget_id: k.budget_id, client: b ? (nomClient.get(b.client_id) ?? '') : '', budget: b ? nomBudget(b) : '', genre: b?.genre ?? 'avance', lignes: [] }
    g.lignes.push(ligne)
    groupes.set(k.budget_id, g)
  }
  return { groupes: [...groupes.values()].sort((x, y) => x.client.localeCompare(y.client) || x.budget.localeCompare(y.budget)), libres }
}

// Les chiffres de TikTok écrits dans les campagnes reliées : la dépense et le résultat de la campagne vont sur son premier ad,
// les autres ads passent à zéro (le total de la campagne ne compte qu'une fois). « client » : celui de la session, ou celui du
// serveur pendant une lecture ; « moi » limite toujours aux lignes de la personne.
export async function synchroniserCampagnesTiktok(client: SupabaseClient, moi: string, seulement?: string[]) {
  let requete = client.from('campagnes').select('id,objectif,tiktok_campagne_id,adsets(ordre,ads(id,ordre))').eq('user_id', moi).not('tiktok_campagne_id', 'is', null)
  if (seulement?.length) requete = requete.in('id', seulement)
  const { data: campagnes, error } = await requete
  if (error) throw new Error(`Lecture des campagnes reliées à TikTok : ${error.message}`)
  const liste = (campagnes ?? []) as { id: string; objectif: string; tiktok_campagne_id: string; adsets: { ordre: number; ads: { id: string; ordre: number }[] }[] }[]
  if (!liste.length) return 0
  const [{ data: totaux }, { data: comptes }, { data: comptesPub }] = await Promise.all([
    client.from('tiktok_totaux').select(CHAMPS_TOTAUX).eq('user_id', moi).eq('niveau', 'campagne').in('id', liste.map((k) => k.tiktok_campagne_id)),
    client.from('tiktok_comptes').select('id,devise,compte_pub_id').eq('user_id', moi),
    client.from('comptes_pub').select('id,taux_dollar').eq('user_id', moi),
  ])
  const parId = new Map(((totaux ?? []) as TotauxCampagneTiktok[]).map((t) => [t.id, t]))
  const compteDe = new Map(((comptes ?? []) as { id: string; devise: string; compte_pub_id: string | null }[]).map((x) => [x.id, x]))
  const tauxDe = new Map(((comptesPub ?? []) as { id: string; taux_dollar: number | null }[]).map((x) => [x.id, x.taux_dollar ? Number(x.taux_dollar) : null]))
  const jour = new Date().toISOString().slice(0, 10)
  let n = 0
  for (const k of liste) {
    const brut = parId.get(k.tiktok_campagne_id)
    if (!brut) continue
    const t = Object.fromEntries(Object.entries(brut).map(([cle, v]) => [cle, cle === 'id' || cle === 'compte_id' ? v : Number(v)])) as TotauxCampagneTiktok
    const compte = compteDe.get(t.compte_id)
    const taux = compte && compte.devise && compte.devise !== 'USD' && compte.compte_pub_id ? tauxDe.get(compte.compte_pub_id) : null
    const depenseUsd = cents(taux ? t.depense / taux : t.depense)
    const ads = [...k.adsets].sort((x, y) => x.ordre - y.ordre).flatMap((s) => [...s.ads].sort((x, y) => x.ordre - y.ordre))
    if (!ads.length) continue
    const [premier, ...autres] = ads
    const { error: e1 } = await client
      .from('ads')
      .update({ depense: cents(t.depense), depense_usd: depenseUsd, resultat: Math.round(resultatTiktok(k.objectif, t).valeur), resultats_au: jour })
      .eq('id', premier.id)
      .eq('user_id', moi)
    if (e1) throw new Error(`Chiffres de TikTok : ${e1.message}`)
    if (autres.length) {
      const { error: e2 } = await client
        .from('ads')
        .update({ depense: 0, depense_usd: 0, resultat: 0, resultats_au: jour })
        .in(
          'id',
          autres.map((x) => x.id),
        )
        .eq('user_id', moi)
      if (e2) throw new Error(`Chiffres de TikTok : ${e2.message}`)
    }
    n++
  }
  return n
}
