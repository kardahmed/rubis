import { daPrecis, ligneCampagne, prixMoyen, prixPrevu, valeurCase, type LigneCampagne } from './colonnes-client'
import { lireResultatsReels } from './donnees-resultats'
import { da, nombre } from './format'
import { resultatMeta } from './meta-libelles'
import type { Dossier } from './nigrou-analyse'
import { periodeDe, type Periode } from './periodes'
import { direPeriode, lireRapport } from './rapport'
import { lireTexte, type CoutMoyen, type TexteAnalyse, type Tuile } from './rapport-analyse'
import { nomSegment } from './repartitions'
import { retour, totaliser } from './resultats-reels'
import { createClient } from './supabase/server'
import type { Client } from './types'

// Rapport : l'analyse et les recommandations (maquette validée par Ahmad le 27/12/2026). Le dossier que Nigrou lit est le
// rapport du client lui-même : ses campagnes de la période, avec les chiffres et les coûts de la vue client (budget consommé
// et commission compris), plus le détail de Meta (pubs, mois, heures, âge et genre, emplacements, wilayas) ramené au même
// coût. Le client ne voit jamais ni dollars ni mes coûts : le dossier n'en contient pas.

type CampMeta = { id: string; depense: number; du: string | null; au: string | null; impressions: number; vues_3s: number; thruplays: number; appels: number; appels_20s: number; appels_60s: number }
type PubMeta = {
  campagne: string
  nom: string
  genre: string
  largeur: number
  hauteur: number
  du: string | null
  au: string | null
  depense: number
  impressions: number
  couverture: number
  vues_3s: number
  thruplays: number
  clics_lien: number
  appels: number
  appels_20s: number
  appels_60s: number
  resultat_type: string
  resultats: number
}
type MoisMeta = { campagne: string; mois: string; depense: number } & Record<'impressions' | 'thruplays' | 'clics_lien' | 'appels' | 'appels_20s' | 'appels_60s' | 'conversations' | 'prospects', number>
type Repart = { campagne: string; cle: string; depense: number; impressions: number; resultats: number }
type DetailMeta = { campagnes: CampMeta[]; pubs: PubMeta[]; mois: MoisMeta[]; heures: { campagne: string; heure: number; resultats: number }[]; age_genre: Repart[]; emplacements: Repart[]; wilayas: { campagne: string; cle: string; clics: number }[] }

// Le résultat qui compte le plus pour un client, quand ses campagnes en comptent plusieurs : vendre avant appeler, appeler
// avant regarder, toucher en dernier.
const PRIORITE = ['achats', 'conversions', 'prospects', 'appels', 'conversations', 'rappels', 'installations', 'évènements', 'inscriptions', 'vues de la page', 'clics', 'visites du profil', 'réponses', 'interactions', 'vues ThruPlay', 'vues de 2 s', 'personnes touchées', 'impressions']
// Le chiffre du mois qui suit ce résultat, dans les jours de Meta.
const CHAMP_MOIS: Partial<Record<string, keyof MoisMeta>> = { appels: 'appels', conversations: 'conversations', prospects: 'prospects', 'vues ThruPlay': 'thruplays', clics: 'clics_lien' }
const FEMININS = new Set(['conversation', 'vue', 'visite', 'installation', 'réponse', 'interaction', 'inscription', 'conversion'])
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0)
// Un montant en dinars dans le dossier : entier, sauf sous 10 DA (deux décimales).
const dinars = (v: number) => (v >= 10 ? Math.round(v) : Math.round(v * 100) / 100)
const pct = (a: number, b: number, decimales = 0) => (b > 0 ? Math.round((a / b) * 100 * 10 ** decimales) / 10 ** decimales : null)
const de = (nom: string) => (/^[aeéèêiîoôuh]/i.test(nom) ? `d’${nom}` : `de ${nom}`)
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const ETATS: Record<string, string> = { alancer: 'à lancer', encours: 'en cours', pause: 'en pause', terminee: 'terminée' }
const moisClair = (m: string) => `${MOIS[Number(m.slice(5, 7)) - 1] ?? m} ${m.slice(0, 4)}`
const formatPub = (p: PubMeta) =>
  p.genre === 'video'
    ? p.hauteur > p.largeur
      ? 'vidéo verticale'
      : p.largeur > 0 && p.hauteur === p.largeur
        ? 'vidéo carrée'
        : p.largeur > 0
          ? 'vidéo horizontale'
          : 'vidéo'
    : p.genre === 'image'
      ? 'image'
      : p.genre
        ? p.genre.replace(/_/g, ' ')
        : 'pub'
const dates = (du: string | null, au: string | null) => (du && au ? majuscule(direPeriode({ cle: 'dates', label: '', depuis: du, jusqua: au }, au)) : '')

type Principal = { nom: string; par: string; mille: boolean; total: number; cout: number; lignes: LigneCampagne[] }

function principal(lignes: LigneCampagne[]): Principal | null {
  const comptes = lignes.filter((l) => l.lancee && l.c.resultat > 0)
  const nom = PRIORITE.find((r) => comptes.some((l) => l.resultats === r)) ?? comptes[0]?.resultats
  if (!nom) return null
  const siennes = comptes.filter((l) => l.resultats === nom)
  return { nom, par: siennes[0]?.objectif?.par ?? '', mille: Boolean(siennes[0]?.objectif?.cpm), total: siennes.reduce((s, l) => s + l.c.resultat, 0), cout: siennes.reduce((s, l) => s + l.cout, 0), lignes: siennes }
}

// Les trois chiffres de tête de la page « Analyse » et le coût moyen du résultat principal : calculés ici, jamais par l'IA.
function tete(lignes: LigneCampagne[], p: Principal | null, meta: Map<string, CampMeta>): { tuiles: Tuile[]; cout_moyen: CoutMoyen | null } {
  const tuiles: Tuile[] = []
  let cout_moyen: CoutMoyen | null = null
  if (p && p.total > 0) {
    const debuts = p.lignes.map((l) => meta.get(l.c.id)?.du ?? l.c.debut).filter((d): d is string => Boolean(d)).sort()
    const fins = p.lignes.map((l) => meta.get(l.c.id)?.au ?? l.c.fin).filter((d): d is string => Boolean(d)).sort()
    tuiles.push({ valeur: nombre(p.total), label: majuscule(p.nom), note: dates(debuts[0] ?? null, fins.at(-1) ?? null) })
    // Au prix client (maquettes validées le 29/12/2026) quand chaque campagne a le sien ; sinon le coût réel.
    const prix = prixMoyen(p.lignes)
    if (prix !== null || p.cout > 0) {
      const valeur = dinars(prix ?? (p.cout / p.total) * (p.mille ? 1000 : 1))
      cout_moyen = { valeur, resultats: p.nom, mille: p.mille }
      const k = p.lignes.length
      tuiles.push({
        valeur: daPrecis(valeur),
        label: p.mille ? `Coût pour 1 000 ${p.nom}` : `Coût moyen ${FEMININS.has(p.par) ? 'd’une' : 'd’un'} ${p.par || 'résultat'}`,
        note: `${k} campagne${k > 1 ? 's' : ''} ${de(p.nom)}`,
      })
    }
  }
  const avecObjectif = lignes.filter((l) => l.lancee && l.c.objectif_calcule > 0)
  if (avecObjectif.length > 0)
    tuiles.push({ valeur: `${avecObjectif.filter((l) => l.c.resultat >= l.c.objectif_calcule).length} sur ${avecObjectif.length}`, label: 'Objectifs atteints', note: 'Campagnes avec un objectif' })
  else {
    const total = lignes.reduce((s, l) => s + l.cout, 0)
    if (total > 0) tuiles.push({ valeur: da(total), label: 'Coût total', note: `${lignes.length} campagne${lignes.length > 1 ? 's' : ''}` })
  }
  return { tuiles: tuiles.slice(0, 3), cout_moyen }
}

// Les campagnes de Meta de ces lignes : l'identifiant chez Meta d'une campagne du plan, ou celui d'une campagne rattachée.
async function idsMeta(lignes: LigneCampagne[]): Promise<Map<string, string>> {
  const supabase = await createClient()
  const plan = lignes.filter((l) => l.c.budget_id && l.c.plateforme === 'Meta').map((l) => l.c.id)
  const ids = new Map<string, string>()
  for (const l of lignes) if (!l.c.budget_id && /^\d{1,32}$/.test(l.c.id)) ids.set(l.c.id, l.c.id)
  if (plan.length > 0) {
    const { data } = await supabase.from('campagnes').select('id,meta_campagne_id').in('id', plan.slice(0, 400))
    for (const r of (data ?? []) as { id: string; meta_campagne_id: string | null }[]) if (r.meta_campagne_id) ids.set(r.id, r.meta_campagne_id)
  }
  return ids
}

function resume(lignes: LigneCampagne[], p: Principal | null) {
  const meme = p ? lignes.filter((l) => l.lancee && l.resultats === p.nom && l.c.resultat > 0) : []
  const total = meme.reduce((s, l) => s + l.c.resultat, 0)
  const cout = meme.reduce((s, l) => s + l.cout, 0)
  const prix = prixMoyen(meme)
  return { campagnes: lignes.length, cout_da: dinars(lignes.reduce((s, l) => s + l.cout, 0)), resultat_principal: p ? { nom: p.nom, nombre: total, cout_moyen_da: prix !== null ? dinars(prix) : total > 0 && cout > 0 ? dinars((cout / total) * (p.mille ? 1000 : 1)) : null } : null }
}

export type DossierRapport = { dossier: Dossier; titre: string; tete: { tuiles: Tuile[]; cout_moyen: CoutMoyen | null } }

// Le dossier de l'analyse d'un rapport : ce que le client voit dans son rapport de cette période, et le détail de Meta.
export async function dossierRapport(client: Client, periode: Periode, jour: string): Promise<DossierRapport | { probleme: string }> {
  const ads = await lireRapport(client.id, periode, jour)
  const lignes = ads.campagnes.map((c) => ligneCampagne(c, ads.budgets)).filter((l) => l.lancee)
  if (lignes.length === 0) return { probleme: 'Aucune campagne lancée sur cette période : il n’y a rien à analyser.' }
  const supabase = await createClient()
  const ids = await idsMeta(lignes)
  const { data } = ids.size > 0 ? await supabase.rpc('rapport_dossier_meta', { p_campagnes: [...new Set(ids.values())] }) : { data: null }
  const detail = (data ?? null) as DetailMeta | null
  const meta = new Map<string, CampMeta>()
  const ligneDe = new Map<string, LigneCampagne>()
  // Le coût pour le client d'une unité de la monnaie du compte Meta, campagne par campagne : son coût dans le rapport
  // (consommé et commission compris) divisé par sa dépense chez Meta. Tout le détail Meta passe par lui.
  const facteur = new Map<string, number>()
  // Au prix client (maquettes validées le 29/12/2026), le coût d'un résultat suit le prix de la campagne : celui d'une pub, ou
  // d'un mois, est son coût réel multiplié par « prix ÷ coût réel d'un résultat de la campagne ». Les montants restent réels.
  const echelle = new Map<string, number>()
  for (const l of lignes) {
    const id = ids.get(l.c.id)
    const m = id ? detail?.campagnes.find((x) => x.id === id) : undefined
    if (!id || !m) continue
    meta.set(l.c.id, m)
    ligneDe.set(id, l)
    if (n(m.depense) > 0 && l.cout > 0) facteur.set(id, l.cout / n(m.depense))
    const prix = prixPrevu(l)
    const reel = l.c.resultat > 0 && l.cout > 0 ? (l.cout / l.c.resultat) * (l.objectif?.cpm ? 1000 : 1) : 0
    if (prix !== null && reel > 0) echelle.set(id, prix / reel)
  }
  const p = principal(lignes)
  const duPrincipal = new Set(p ? p.lignes.flatMap((l) => (ids.get(l.c.id) ? [ids.get(l.c.id) as string] : [])) : [])

  const campagnes = lignes.map((l) => {
    const m = meta.get(l.c.id)
    const cpr = valeurCase(l, 'cout_resultat')
    return {
      nom: l.c.nom,
      plateforme: l.c.plateforme,
      objectif: l.c.objectif,
      zone: l.c.zone || undefined,
      etat: ETATS[l.c.etat] ?? l.c.etat,
      du: m?.du ?? l.c.debut,
      au: m?.au ?? l.c.fin,
      resultat_nom: l.resultats,
      resultats: l.c.resultat,
      objectif_calcule: l.c.objectif_calcule > 0 ? l.c.objectif_calcule : null,
      part_objectif_pct: l.c.objectif_calcule > 0 ? pct(l.c.resultat, l.c.objectif_calcule) : null,
      cout_da: dinars(l.cout),
      cout_par_resultat_da: cpr === null ? null : dinars(cpr),
      par_mille: Boolean(l.objectif?.cpm),
      budget_consomme_da: l.c.budget_id ? dinars(l.c.consomme_da) : null,
      impressions: l.m.impressions ?? (m ? n(m.impressions) : null),
      couverture: l.m.couverture ?? null,
      thruplays: l.m.thruplays ?? (m && n(m.thruplays) > 0 ? n(m.thruplays) : null),
      ...(m && n(m.appels) > 0 ? { appels_20s: n(m.appels_20s), appels_60s: n(m.appels_60s) } : {}),
      ...(m && n(m.vues_3s) > 0 ? { accroche_pct: pct(n(m.vues_3s), n(m.impressions), 1), tenue_pct: pct(n(m.thruplays), n(m.vues_3s), 1) } : {}),
    }
  })

  const pubs = (detail?.pubs ?? []).slice(0, 20).flatMap((a) => {
    const l = ligneDe.get(a.campagne)
    if (!l) return []
    const f = facteur.get(a.campagne)
    const cout = f ? n(a.depense) * f : null
    const res = n(a.resultats)
    const mille = ['reach', 'impressions'].includes(a.resultat_type)
    return [
      {
        nom: a.nom || 'Sans nom',
        campagne: l.c.nom,
        format: formatPub(a),
        du: a.du,
        au: a.au,
        cout_da: cout === null ? null : dinars(cout),
        resultat_nom: a.resultat_type ? resultatMeta(a.resultat_type) : l.resultats,
        resultats: res,
        cout_par_resultat_da: cout !== null && res > 0 ? dinars((cout / res) * (mille ? 1000 : 1) * (echelle.get(a.campagne) ?? 1)) : null,
        par_mille: mille,
        impressions: n(a.impressions),
        couverture: n(a.couverture),
        repetition: n(a.couverture) > 0 ? Math.round((n(a.impressions) / n(a.couverture)) * 100) / 100 : null,
        ...(n(a.vues_3s) > 0 ? { accroche_pct: pct(n(a.vues_3s), n(a.impressions), 1), tenue_pct: pct(n(a.thruplays), n(a.vues_3s), 1) } : {}),
        ...(n(a.appels) > 0 ? { appels: n(a.appels), appels_20s: n(a.appels_20s), appels_60s: n(a.appels_60s) } : {}),
      },
    ]
  })

  // Mois par mois : le coût de toutes les campagnes, et le résultat principal avec le coût des seules campagnes qui le comptent.
  const champ = p ? CHAMP_MOIS[p.nom] : undefined
  const parMois = new Map<string, { cout: number; nombre: number; coutPrincipal: number }>()
  for (const x of detail?.mois ?? []) {
    const f = facteur.get(x.campagne)
    if (!f) continue
    const o = parMois.get(x.mois) ?? { cout: 0, nombre: 0, coutPrincipal: 0 }
    o.cout += n(x.depense) * f
    if (champ && duPrincipal.has(x.campagne)) {
      o.nombre += n(x[champ])
      o.coutPrincipal += n(x.depense) * f * (echelle.get(x.campagne) ?? 1)
    }
    parMois.set(x.mois, o)
  }
  const mois = [...parMois.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([m, o]) => ({ mois: moisClair(m), cout_da: dinars(o.cout), ...(champ && p ? { [p.nom]: o.nombre, [`cout_par_${p.par || 'resultat'}_da`]: o.nombre > 0 ? dinars(o.coutPrincipal / o.nombre) : null } : {}) }))

  const somme = (rows: { campagne: string; cle: string; resultats: number }[]) => {
    const t = new Map<string, number>()
    for (const r of rows) if (duPrincipal.has(r.campagne)) t.set(r.cle, (t.get(r.cle) ?? 0) + n(r.resultats))
    return t
  }
  const heures = new Map<number, number>()
  for (const h of detail?.heures ?? []) if (duPrincipal.has(h.campagne)) heures.set(n(h.heure), (heures.get(n(h.heure)) ?? 0) + n(h.resultats))
  const ages = [...somme(detail?.age_genre ?? [])].filter(([cle, v]) => v > 0 && !cle.includes('unknown') && !cle.startsWith('Unknown')).sort((a, b) => b[1] - a[1]).slice(0, 10)
  const coutEmplacement = new Map<string, number>()
  let coutTotalEmplacements = 0
  for (const r of detail?.emplacements ?? [])
    if (duPrincipal.has(r.campagne)) {
      const c = n(r.depense) * (facteur.get(r.campagne) ?? 0)
      coutEmplacement.set(r.cle, (coutEmplacement.get(r.cle) ?? 0) + c)
      coutTotalEmplacements += c
    }
  const emplacements = [...somme(detail?.emplacements ?? [])].filter(([cle]) => !cle.startsWith('unknown')).sort((a, b) => b[1] - a[1]).slice(0, 8)
  const wilayas = [...new Set((detail?.wilayas ?? []).map((w) => w.campagne))].flatMap((id) => {
    const l = ligneDe.get(id)
    const liste = (detail?.wilayas ?? []).filter((w) => w.campagne === id && n(w.clics) > 0 && w.cle !== 'Unknown').slice(0, 6)
    return l && liste.length > 0 ? [{ campagne: l.c.nom, clics: liste.map((w) => [nomSegment('wilaya', w.cle), n(w.clics)]) }] : []
  })

  const budgets = ads.budgets
  const total = budgets.reduce((s, b) => s + b.budget, 0)
  const consomme = budgets.reduce((s, b) => s + b.consomme, 0)

  // Les ventes saisies sur les budgets de la période (pour « Rentabilité »).
  let ventes: Record<string, unknown> = { saisies: false }
  const lus = await Promise.all(budgets.map((b) => lireResultatsReels(b.id).catch(() => null)))
  const tots = lus.flatMap((r) => (r ? [totaliser(r.mois)] : [])).filter((t) => t.saisis > 0)
  if (tots.length > 0) {
    const s = (f: (t: (typeof tots)[number]) => number | null) => tots.reduce((a, t) => a + (f(t) ?? 0), 0)
    const ca = s((t) => t.chiffre_affaires)
    const consommeSaisi = s((t) => t.consommeSaisi)
    ventes = { saisies: true, rendez_vous: s((t) => t.rendez_vous), ventes: s((t) => t.ventes), chiffre_affaires_da: ca, budget_consomme_da: consommeSaisi, retour: retour(consommeSaisi, ca) }
  }

  // La période d'avant, de même longueur, quand ses campagnes ne sont pas celles de cette période (sinon rien à comparer).
  let periode_avant: Record<string, unknown> | undefined
  if (periode.depuis) {
    const jours = Math.round((Date.parse(`${periode.jusqua}T00:00:00Z`) - Date.parse(`${periode.depuis}T00:00:00Z`)) / 86_400_000) + 1
    const decale = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10)
    const avant = periodeDe('dates', decale(periode.depuis, -jours), decale(periode.depuis, -1), jour)
    const adsAvant = await lireRapport(client.id, avant, jour).catch(() => null)
    const lignesAvant = (adsAvant?.campagnes ?? []).map((c) => ligneCampagne(c, adsAvant?.budgets ?? [])).filter((l) => l.lancee)
    const ici = new Set(lignes.map((l) => l.c.id))
    if (lignesAvant.length > 0 && !lignesAvant.some((l) => ici.has(l.c.id))) periode_avant = { periode: direPeriode(avant, jour), ...resume(lignesAvant, p) }
  }

  const t = tete(lignes, p, meta)
  const dossier: Dossier = {
    client: client.nom,
    periode: direPeriode(periode, jour),
    lu_le: jour,
    campagnes,
    resultat_principal: p
      ? { nom: p.nom, total: p.total, cout_da: dinars(p.cout), cout_moyen_da: t.cout_moyen?.valeur ?? null, par_mille: p.mille, campagnes: p.lignes.map((l) => l.c.nom) }
      : null,
    pubs,
    mois,
    heures: [...heures.entries()].sort((a, b) => a[0] - b[0]).filter(([, v]) => v > 0),
    age_genre: ages.map(([cle, v]) => [nomSegment('age_genre', cle), v]),
    emplacements: emplacements.map(([cle, v]) => [nomSegment('placement', cle), v, coutTotalEmplacements > 0 ? pct(coutEmplacement.get(cle) ?? 0, coutTotalEmplacements) : null]),
    wilayas,
    budget: budgets.length > 0 ? { total_da: dinars(total), consomme_da: dinars(consomme), disponible_da: dinars(Math.max(0, total - consomme)) } : null,
    ...(periode_avant ? { periode_avant } : {}),
    ventes,
    chiffres_de_tete: t.tuiles.map((x) => `${x.label} : ${x.valeur}`),
  }
  return { dossier, titre: `${client.nom}, rapport ${direPeriode(periode, jour)}`, tete: t }
}

// ---------- Les analyses enregistrées ----------

export type AnalyseRapport = {
  id: string
  du: string | null
  au: string
  etat: 'attente' | 'faite' | 'erreur'
  erreur: string
  dossier: Dossier
  brouillon: TexteAnalyse
  texte: TexteAnalyse | null
  valide_le: string | null
  cree_le: string
}
const COLONNES = 'id,du,au,etat,erreur,dossier,brouillon,texte,valide_le,cree_le'
const vers = (r: Record<string, unknown>): AnalyseRapport => ({
  id: String(r.id),
  du: (r.du as string | null) ?? null,
  au: String(r.au),
  etat: r.etat === 'faite' || r.etat === 'erreur' ? r.etat : 'attente',
  erreur: String(r.erreur ?? ''),
  dossier: (r.dossier && typeof r.dossier === 'object' ? r.dossier : {}) as Dossier,
  brouillon: lireTexte(r.brouillon),
  texte: r.texte ? lireTexte(r.texte) : null,
  valide_le: (r.valide_le as string | null) ?? null,
  cree_le: String(r.cree_le),
})

// L'analyse d'une période dans l'onglet « Rapport » : la plus récente qui part du même jour et ne va pas plus loin.
// « absente » : la table n'est pas encore dans la base (avant la migration du 27/12/2026).
export async function lireAnalyseRapport(client: string, p: Periode, validee = false): Promise<AnalyseRapport | null | 'absente'> {
  const supabase = await createClient()
  let q = supabase.from('rapport_analyses').select(COLONNES).eq('client_id', client).lte('au', p.jusqua)
  q = p.depuis ? q.eq('du', p.depuis) : q.is('du', null)
  if (validee) q = q.not('texte', 'is', null)
  const { data, error } = await q.order('au', { ascending: false }).order(validee ? 'valide_le' : 'cree_le', { ascending: false }).limit(1).maybeSingle()
  if (error) return /rapport_analyses|PGRST205|42P01/.test(`${error.code} ${error.message}`) ? 'absente' : null
  return data ? vers(data as Record<string, unknown>) : null
}

export async function lireAnalyseValidee(client: string, p: Periode): Promise<AnalyseRapport | null> {
  const a = await lireAnalyseRapport(client, p, true)
  return a && a !== 'absente' ? a : null
}

// La période d'une analyse, en clair : « jusqu'au 27 décembre 2026 », « du 1er au 27 décembre 2026 ».
export const periodeAnalyse = (a: Pick<AnalyseRapport, 'du' | 'au'>) => direPeriode({ cle: a.du ? 'dates' : '', label: '', depuis: a.du, jusqua: a.au }, a.au)

// L'analyse validée que montre le lien d'un rapport (sans compte).
export async function lireAnalysePublique(empreinte: string): Promise<{ du: string | null; au: string; texte: TexteAnalyse } | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('rapport_public_analyse', { p_empreinte: empreinte })
  if (error || !data) return null
  const lu = data as { du: string | null; au: string; texte: unknown }
  return lu.texte ? { du: lu.du ?? null, au: String(lu.au), texte: lireTexte(lu.texte) } : null
}
