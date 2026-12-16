import { direBc, lireCampagne } from './attribution-lot'
import { nomBudget } from './budgets'
import { aujourdhui } from './calculs'
import { versAppuis } from './connaissances'
import { listerClients } from './donnees'
import { lireBuying, periodeDe, type LigneBuying } from './donnees-buying'
import { connaissancesValidees } from './donnees-connaissances'
import type { CampagneMeta } from './donnees-campagnes-meta'
import { lireReperes, type Reperes } from './donnees-reperes'
import { lireResultatsReels } from './donnees-resultats'
import { objectifMeta, resultatMeta } from './meta-libelles'
import { planPourNigrou, type Dossier, type EtatVerdict, type LignePlan, type ResultatAnalyse } from './nigrou-analyse'
import { NOTES, noter, type Repere } from './reperes'
import { coutPar, retour, totaliser } from './resultats-reels'
import { createClient } from './supabase/server'

// Nigrou analyste : ce qui peut s'analyser, le dossier de chiffres d'un périmètre, et les analyses déjà faites.

// Un périmètre : des campagnes de Meta sous un titre. Soit celles d'un bon de commande ou d'une avance (« b:<budget> »),
// soit un lot pas encore attribué, que Rubis reconnaît au nom ou au tag Meta (« l:<client ou ->:<numéro ou -> »).
export type Perimetre = { cle: string; titre: string; sous: string; client_id: string | null; budget_id: string | null; campagnes: string[]; dollars: number; diffuse: boolean }
type Charge = { perimetres: Perimetre[]; lignes: LigneBuying[] }

const dollarsDe = (l: LigneBuying) => (l.chiffres && l.meta ? (l.meta.compte.devise === 'USD' ? l.chiffres.depense : (l.chiffres.dollars ?? 0)) : 0)

async function charger(): Promise<Charge> {
  const supabase = await createClient()
  const [lignes, annee, clients, tags] = await Promise.all([
    lireBuying(periodeDe('', '', '')),
    // Les lots pas encore attribués : seulement les campagnes diffusées cette année, comme sur « Attribuer en lot »
    // (« que les campagnes de 2026 », Ahmad, 16/12/2026).
    lireBuying(periodeDe('annee')),
    listerClients(),
    supabase
      .from('meta_campagnes')
      .select('id,etiquettes')
      .then((r) => new Map(((r.data ?? []) as { id: string; etiquettes: unknown }[]).map((c) => [c.id, Array.isArray(c.etiquettes) ? (c.etiquettes as unknown[]).filter((e): e is string => typeof e === 'string') : []]))),
  ])
  const cetteAnnee = new Set(annee.flatMap((l) => (l.meta && (dollarsDe(l) > 0 || (l.chiffres?.impressions ?? 0) > 0) ? [l.meta.id] : [])))
  const groupes = new Map<string, Perimetre>()
  for (const l of lignes) {
    if (!l.meta || l.interne) continue
    const dollars = dollarsDe(l)
    let g: Perimetre
    if (l.plan) {
      const cle = `b:${l.plan.budget.id}`
      g = groupes.get(cle) ?? { cle, titre: l.plan.client_nom, sous: nomBudget(l.plan.budget), client_id: l.plan.budget.client_id, budget_id: l.plan.budget.id, campagnes: [], dollars: 0, diffuse: false }
    } else {
      // Pas encore attribuée : elle ne compte que si elle a été diffusée cette année, et si son nom ou son tag dit à qui elle est.
      if (!cetteAnnee.has(l.meta.id)) continue
      const lu = lireCampagne(l.meta.nom, tags.get(l.meta.id) ?? [], clients)
      if (!lu.client && !lu.numero) continue
      const cle = `l:${lu.client?.id ?? '-'}:${(lu.numero ?? '-').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40) || '-'}`
      g = groupes.get(cle) ?? { cle, titre: lu.client?.nom ?? 'Client non reconnu', sous: `${lu.numero ? direBc(lu.numero) : 'Sans numéro de bon de commande'}, pas encore attribué`, client_id: lu.client?.id ?? null, budget_id: null, campagnes: [], dollars: 0, diffuse: false }
    }
    g.campagnes.push(l.meta.id)
    g.dollars += dollars
    g.diffuse ||= l.meta.diffuse
    groupes.set(g.cle, g)
  }
  const perimetres = [...groupes.values()].map((g) => ({ ...g, dollars: Math.round(g.dollars * 100) / 100 })).sort((a, b) => Number(b.diffuse) - Number(a.diffuse) || b.dollars - a.dollars || a.titre.localeCompare(b.titre, 'fr'))
  return { perimetres, lignes }
}

export const listerPerimetres = async () => (await charger()).perimetres

// ---------- Le dossier ----------

const deux = (n: number | null) => (n === null ? null : Math.round(n * (n >= 0.1 ? 100 : 10000)) / (n >= 0.1 ? 100 : 10000))
const liste = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : [])

// Le dossier d'un périmètre : ce que la base calcule sur ses campagnes (nigrou_dossier), avec en plus ce que Rubis sait à côté :
// les repères maison de ses campagnes, les ventes saisies et le retour visé du client. Tout nombre que Nigrou a le droit
// d'écrire est donc dans le dossier, et se revérifie.
async function assembler(p: Perimetre, miennes: CampagneMeta[], reperes: Reperes | null): Promise<Dossier | null> {
  if (p.campagnes.length === 0) return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('nigrou_dossier', { p_campagnes: p.campagnes.slice(0, 400) })
  if (error || !data || typeof data !== 'object') return null
  const brut = data as Dossier
  const type = String(brut.resultat_type ?? '')

  // Les repères maison : mes coûts passés pour le même résultat, dans le même pays.
  const duPerimetre = new Set(p.campagnes)
  const reperes_maison: Record<string, unknown>[] = []
  const principaux = new Map<string, Repere>()
  for (const m of miennes) {
    const t = m.totaux
    if (!duPerimetre.has(m.id) || !t || !t.resultats || !(t.resultats > 0)) continue
    const r = reperes?.de(m.id, t.resultat_type)
    if (!r || r.bon === null || r.cher === null) continue
    const depense = m.compte.devise === 'USD' ? t.depense : t.dollars
    const note = noter(depense === null ? null : (depense / t.resultats) * (r.mille ? 1000 : 1), r)
    reperes_maison.push({ campagne: m.nom, cout: r.unite, pays: r.pays, campagnes_comparees: r.n, bon_sous: deux(r.bon), cher_au_dessus: deux(r.cher), note: note ? NOTES[note][1].toLowerCase() : null })
    if (t.resultat_type === type) principaux.set(r.cle, r)
  }
  // Le repère du résultat principal, quand toutes les campagnes qui le comptent se comparent au même.
  const total = (brut.total ?? {}) as Record<string, unknown>
  const resultats = Number(total.resultats ?? 0)
  const depenseUtile = Number(total.depense_des_campagnes_a_resultat ?? 0)
  const principal = principaux.size === 1 ? [...principaux.values()][0] : null
  const notePrincipale = principal && resultats > 0 ? noter((depenseUtile / resultats) * (principal.mille ? 1000 : 1), principal) : null

  // Les ventes : elles se saisissent sur un bon de commande ou une avance. Sans budget, rien ne peut être saisi.
  let ventes: Record<string, unknown> = { saisies: false, ...(p.budget_id ? {} : { pourquoi: 'ces campagnes ne sont pas encore attribuées à un bon de commande dans Rubis : les ventes ne peuvent pas encore se saisir' }) }
  if (p.budget_id) {
    const rr = await lireResultatsReels(p.budget_id).catch(() => null)
    const tot = rr ? totaliser(rr.mois) : null
    if (rr && tot && tot.saisis > 0)
      ventes = {
        saisies: true,
        mois_saisis: tot.saisis,
        rendez_vous: tot.rendez_vous,
        ventes: tot.ventes,
        chiffre_affaires_da: tot.chiffre_affaires,
        budget_consomme_da: tot.consommeSaisi,
        cout_par_vente_da: coutPar(tot.consommeSaisi, tot.ventes),
        retour: retour(tot.consommeSaisi, tot.chiffre_affaires),
        par_mois: rr.mois.filter((m) => m.saisi_le !== null).map((m) => ({ mois: m.mois.slice(0, 7), rendez_vous: m.rendez_vous, ventes: m.ventes, chiffre_affaires_da: m.chiffre_affaires, budget_consomme_da: m.consomme, retour: retour(m.consomme, m.chiffre_affaires) })),
      }
  }
  let retour_vise: number | null = null
  if (p.client_id) {
    const { data: client } = await supabase.from('clients').select('retour_vise').eq('id', p.client_id).maybeSingle()
    const v = Number((client as { retour_vise: number | string | null } | null)?.retour_vise ?? 0)
    retour_vise = v > 0 ? v : null
  }

  return {
    ...brut,
    resultat_nom: type ? resultatMeta(type) : '',
    campagnes: liste(brut.campagnes).map((c) => ({ ...c, objectif: objectifMeta(String(c.objectif ?? '')), resultat_nom: c.resultat_type ? resultatMeta(String(c.resultat_type)) : '' })),
    pubs: liste(brut.pubs).map((a) => ({ ...a, resultat_nom: a.resultat_type ? resultatMeta(String(a.resultat_type)) : '' })),
    repere_du_resultat: principal ? { cout: principal.unite, pays: principal.pays, campagnes_comparees: principal.n, bon_sous: deux(principal.bon), cher_au_dessus: deux(principal.cher), note: notePrincipale ? NOTES[notePrincipale][1].toLowerCase() : null } : null,
    reperes_maison,
    ventes,
    retour_vise,
    // Ce que Nigrou sait des plateformes : seulement ce qu'Ahmad a validé.
    connaissances: versAppuis(await connaissancesValidees().catch(() => [])),
    // Ce qu'Ahmad a déjà décidé sur les conseils de Nigrou pour ce client : Nigrou ne le repropose pas.
    plan: planPourNigrou((await lirePlan(p).catch(() => null)) ?? [], aujourdhui()),
  }
}

// Le périmètre demandé et son dossier, relus côté serveur : rien de ce que le navigateur envoie ne choisit les campagnes.
export async function preparerAnalyses(cles: string[] | 'toutes'): Promise<{ perimetre: Perimetre; dossier: Dossier | null }[]> {
  const { perimetres, lignes } = await charger()
  const voulus = cles === 'toutes' ? perimetres : perimetres.filter((p) => cles.includes(p.cle))
  if (voulus.length === 0) return []
  // Les repères se calculent une fois, sur toutes mes campagnes.
  const miennes = lignes.flatMap((l) => (l.meta ? [l.meta] : []))
  const reperes = await lireReperes(miennes).catch(() => null)
  const sortie: { perimetre: Perimetre; dossier: Dossier | null }[] = []
  for (const perimetre of voulus) sortie.push({ perimetre, dossier: await assembler(perimetre, miennes, reperes).catch(() => null) })
  return sortie
}

// ---------- Les analyses faites ----------

export type AnalyseLue = {
  id: string
  cle: string
  client_id: string | null
  budget_id: string | null
  titre: string
  sous: string
  campagnes: string[]
  // « interrompue » : restée en attente trop longtemps (le serveur a redémarré pendant qu'elle tournait).
  etat: 'attente' | 'faite' | 'erreur' | 'interrompue'
  dossier: Dossier
  resultat: ResultatAnalyse | null
  modele: string
  jetons_entree: number
  jetons_sortie: number
  cout_usd: number | null
  erreur: string
  cree_le: string
}
const CHAMPS = 'id,cle,client_id,budget_id,titre,sous,campagnes,etat,dossier,resultat,modele,jetons_entree,jetons_sortie,cout_usd,erreur,cree_le'
// Une analyse prend une à trois minutes. Au-delà de six, elle ne finira plus.
const TROP_LONG = 6 * 60_000
const etatVrai = (etat: string, creeLe: string, maintenant: number): AnalyseLue['etat'] =>
  etat === 'faite' || etat === 'erreur' ? etat : maintenant - Date.parse(creeLe) > TROP_LONG ? 'interrompue' : 'attente'
const resultatVrai = (r: unknown): ResultatAnalyse | null => {
  const x = r as ResultatAnalyse | null
  return x && x.verdict && Array.isArray(x.constats) && Array.isArray(x.actions) && Array.isArray(x.inconnus) ? x : null
}

export type DerniereAnalyse = { id: string; etat: AnalyseLue['etat']; verdict: EtatVerdict | null; phrase: string; cree_le: string }
// La dernière analyse de chaque périmètre, pour la liste : une analyse réussie passe devant une plus récente qui a échoué,
// mais une analyse en cours passe devant tout. « null » : la base n'a pas encore la table.
export async function dernieresAnalyses(): Promise<Map<string, DerniereAnalyse> | null> {
  const supabase = await createClient()
  const maintenant = Date.now()
  const { data, error } = await supabase.from('nigrou_analyses').select('id,cle,etat,verdict:resultat->verdict,cree_le').order('cree_le', { ascending: false }).limit(400)
  if (error) return null
  const sortie = new Map<string, DerniereAnalyse>()
  for (const l of (data ?? []) as { id: string; cle: string; etat: string; verdict: ResultatAnalyse['verdict'] | null; cree_le: string }[]) {
    const etat = etatVrai(l.etat, l.cree_le, maintenant)
    const deja = sortie.get(l.cle)
    if (deja && (deja.etat === 'attente' || deja.etat === 'faite' || etat !== 'faite')) continue
    sortie.set(l.cle, { id: l.id, etat, verdict: etat === 'faite' ? (l.verdict?.etat ?? null) : null, phrase: etat === 'faite' ? [l.verdict?.phrase, l.verdict?.suite].filter(Boolean).join(' ') : '', cree_le: l.cree_le })
  }
  return sortie
}

export async function lireAnalyse(id: string): Promise<AnalyseLue | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null
  const supabase = await createClient()
  const { data } = await supabase.from('nigrou_analyses').select(CHAMPS).eq('id', id).maybeSingle()
  if (!data) return null
  const l = data as Record<string, unknown>
  return {
    ...(l as unknown as AnalyseLue),
    etat: etatVrai(String(l.etat), String(l.cree_le), Date.now()),
    dossier: (l.dossier && typeof l.dossier === 'object' ? l.dossier : {}) as Dossier,
    resultat: resultatVrai(l.resultat),
    cout_usd: l.cout_usd === null || l.cout_usd === undefined ? null : Number(l.cout_usd),
    jetons_entree: Number(l.jetons_entree ?? 0),
    jetons_sortie: Number(l.jetons_sortie ?? 0),
  }
}

// ---------- Le plan d'un client ----------

const CHAMPS_PLAN = 'id,cle,client_id,analyse_id,rang,titre,pourquoi,genre,etat,cree_le,fait_le'

// Les décisions d'Ahmad sur les conseils de Nigrou : celles du client quand Rubis le reconnaît, et toujours celles du même
// périmètre. Les plus récentes d'abord. « null » : la base n'a pas encore la table du plan.
export async function lirePlan(p: { cle: string; client_id: string | null }): Promise<LignePlan[] | null> {
  const supabase = await createClient()
  const lire = (colonne: 'cle' | 'client_id', valeur: string) => supabase.from('nigrou_plan').select(CHAMPS_PLAN).eq(colonne, valeur).order('cree_le', { ascending: false }).limit(200)
  const [parCle, parClient] = await Promise.all([lire('cle', p.cle), p.client_id ? lire('client_id', p.client_id) : null])
  if (parCle.error || parClient?.error) return null
  const vues = new Map<string, LignePlan>()
  for (const l of [...(parCle.data ?? []), ...(parClient?.data ?? [])] as LignePlan[]) vues.set(l.id, { ...l, rang: Number(l.rang) })
  return [...vues.values()].sort((a, b) => b.cree_le.localeCompare(a.cree_le))
}

// Le retour de chaque budget (chiffre d'affaires saisi pour 1 DA de pub) et le retour visé de chaque client, pour la liste.
export async function lireRetours(perimetres: Perimetre[]): Promise<{ retours: Map<string, { saisies: boolean; retour: number | null }>; vises: Map<string, number> }> {
  const supabase = await createClient()
  const budgets = [...new Set(perimetres.flatMap((p) => (p.budget_id ? [p.budget_id] : [])))]
  const retours = new Map<string, { saisies: boolean; retour: number | null }>()
  await Promise.all(
    budgets.map(async (b) => {
      const rr = await lireResultatsReels(b).catch(() => null)
      const tot = rr ? totaliser(rr.mois) : null
      retours.set(b, { saisies: Boolean(tot && tot.saisis > 0), retour: tot ? retour(tot.consommeSaisi, tot.chiffre_affaires) : null })
    }),
  )
  const { data } = await supabase.from('clients').select('id,retour_vise').not('retour_vise', 'is', null)
  const vises = new Map(((data ?? []) as { id: string; retour_vise: number | string }[]).map((c) => [c.id, Number(c.retour_vise)]))
  return { retours, vises }
}
