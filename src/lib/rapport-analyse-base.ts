// Rapport : l'analyse et les recommandations (maquette validée par Ahmad le 27/12/2026) : la forme du texte, sa lecture sûre et
// ce que le client en voit. Rien ici ne parle à l'IA ni à la base : la page de l'onglet « Rapport » s'en sert aussi dans le navigateur.
import { da, nombre } from './format'
import type { Calcul } from './nigrou-analyse'

export type ClePartie = 'bilan' | 'creatifs' | 'audience' | 'apres_clic' | 'strategie' | 'couts' | 'avant_apres' | 'rentabilite'
// Les parties, dans l'ordre du rapport. « Après le clic » : la landing page d'une campagne qui mène à une page ; pour des
// appels, leur durée ; pour des messages, les conversations.
export const PARTIES: [ClePartie, string][] = [
  ['bilan', 'Bilan'],
  ['creatifs', 'Créatifs'],
  ['audience', 'Audience'],
  ['apres_clic', 'Après le clic'],
  ['strategie', 'Stratégie'],
  ['couts', 'Coûts dans le temps'],
  ['avant_apres', 'Avant / après'],
  ['rentabilite', 'Rentabilité'],
]
export const NOM_PARTIE = Object.fromEntries(PARTIES) as Record<ClePartie, string>
export const CLES = PARTIES.map(([c]) => c)

export type Partie = { cle: ClePartie; titre: string; detail: string; calculs?: Calcul[]; a_verifier?: string[] }
export type Reco = { titre: string; pourquoi: string; calculs?: Calcul[]; a_verifier?: string[] }
export type AudienceTest = { nom: string; plateforme: 'Meta' | 'TikTok'; budget: number }
// Les chiffres de tête et le coût moyen du résultat principal : calculés par Rubis sur le rapport (jamais par l'IA), ils se
// figent avec le brouillon. « mille » : un coût pour 1 000 (personnes touchées, impressions).
export type Tuile = { valeur: string; label: string; note: string }
export type CoutMoyen = { valeur: number; resultats: string; mille: boolean }
export type TexteAnalyse = { parties: Partie[]; recos: Reco[]; test: AudienceTest[]; tuiles: Tuile[]; cout_moyen: CoutMoyen | null }

const court = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const lireCalculs = (v: unknown): Calcul[] =>
  Array.isArray(v) ? (v as { valeur?: unknown; formule?: unknown }[]).flatMap((c) => (c && typeof c.formule === 'string' && Number.isFinite(Number(c.valeur)) ? [{ valeur: Number(c.valeur), formule: c.formule.slice(0, 400) }] : [])) : []
const lireListe = (v: unknown) => (Array.isArray(v) ? (v as unknown[]).flatMap((x) => (typeof x === 'string' && x.trim() ? [x.trim().slice(0, 40)] : [])) : [])
const montant = (v: unknown) => {
  const n = Math.round(Number(String(v ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')))
  return Number.isFinite(n) && n > 0 && n < 1_000_000_000 ? n : 0
}

// Un texte lu dans la base ou rendu par l'IA, remis en forme sûre : des parties connues, une fois chacune, dans l'ordre du
// rapport ; au plus cinq recommandations et trois audiences ; des montants entiers.
export function lireTexte(v: unknown): TexteAnalyse {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const vues = new Set<ClePartie>()
  const parties = (Array.isArray(o.parties) ? (o.parties as Record<string, unknown>[]) : [])
    .flatMap((p): Partie[] => {
      const cle = String(p?.cle ?? '').trim().toLowerCase() as ClePartie
      if (!CLES.includes(cle) || vues.has(cle)) return []
      const titre = court(p.titre, 200)
      const detail = court(p.detail, 800)
      if (!titre && !detail) return []
      vues.add(cle)
      return [{ cle, titre, detail, calculs: lireCalculs(p.calculs), a_verifier: lireListe(p.a_verifier) }]
    })
    .sort((a, b) => CLES.indexOf(a.cle) - CLES.indexOf(b.cle))
  const recos = (Array.isArray(o.recos) ? (o.recos as Record<string, unknown>[]) : [])
    .flatMap((r): Reco[] => {
      const titre = court(r?.titre, 160)
      return titre ? [{ titre, pourquoi: court(r.pourquoi, 600), calculs: lireCalculs(r.calculs), a_verifier: lireListe(r.a_verifier) }] : []
    })
    .slice(0, 5)
  const test = (Array.isArray(o.test) ? (o.test as Record<string, unknown>[]) : [])
    .flatMap((a): AudienceTest[] => {
      const nom = court(a?.nom, 100)
      const budget = montant(a?.budget)
      return nom && budget ? [{ nom, plateforme: String(a.plateforme) === 'TikTok' ? 'TikTok' : 'Meta', budget }] : []
    })
    .slice(0, 3)
  const tuiles = (Array.isArray(o.tuiles) ? (o.tuiles as Record<string, unknown>[]) : []).slice(0, 3).map((t) => ({ valeur: court(t?.valeur, 40), label: court(t?.label, 80), note: court(t?.note, 120) }))
  const c = o.cout_moyen as Record<string, unknown> | null | undefined
  const cout_moyen = c && Number(c.valeur) > 0 ? { valeur: Number(c.valeur), resultats: court(c.resultats, 40), mille: Boolean(c.mille) } : null
  return { parties, recos, test, tuiles, cout_moyen }
}

export const aVerifier = (t: TexteAnalyse) => [...t.parties.flatMap((p) => p.a_verifier ?? []), ...t.recos.flatMap((r) => r.a_verifier ?? [])].length

// Les résultats attendus d'un budget de test, au coût moyen du résultat principal (pour 1 000 quand c'est un coût pour mille).
export function attendus(budget: number, c: CoutMoyen | null): number | null {
  if (!c || !(c.valeur > 0) || !(budget > 0)) return null
  return Math.round((budget / c.valeur) * (c.mille ? 1000 : 1))
}

// ---------- Ce que le client voit ----------

const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const FEMININ_PLURIEL = /^(conversations|vues|visites|installations|réponses|interactions|inscriptions|conversions|personnes|impressions)/
const montantClair = (n: number) => (n >= 10 ? da(n) : `${n.toFixed(2).replace('.', ',')}\u00a0DA`)

export type VueAnalyse = {
  tuiles: Tuile[]
  parties: { cle: ClePartie; nom: string; titre: string; detail: string }[]
  recos: { titre: string; pourquoi: string }[]
  audiences: { nom: string; plateforme: string; budget: number; attendus: number | null }[]
  total: number
  totalAttendus: number | null
  tuilesRecos: Tuile[]
}

// Le texte validé, prêt à montrer : les résultats attendus de chaque audience au coût moyen, et les deux chiffres de tête
// de la page « Nos recommandations ».
export function vueAnalyse(t: TexteAnalyse): VueAnalyse {
  const audiences = t.test.map((a) => ({ ...a, attendus: attendus(a.budget, t.cout_moyen) }))
  const total = audiences.reduce((s, a) => s + a.budget, 0)
  const totalAttendus = audiences.length > 0 && audiences.every((a) => a.attendus !== null) ? audiences.reduce((s, a) => s + (a.attendus ?? 0), 0) : null
  const tuilesRecos: Tuile[] = []
  if (audiences.length > 0) {
    tuilesRecos.push({ valeur: da(total), label: 'Budget proposé', note: `Pour tester ${audiences.length > 1 ? `${audiences.length} nouvelles audiences` : 'une nouvelle audience'}` })
    const c = t.cout_moyen
    if (c && totalAttendus !== null)
      tuilesRecos.push({
        valeur: `≈\u00a0${nombre(totalAttendus)}`,
        label: `${majuscule(c.resultats)} ${FEMININ_PLURIEL.test(c.resultats) ? 'attendues' : 'attendus'}`,
        note: c.mille ? `Au coût moyen de vos campagnes : ${montantClair(c.valeur)} pour 1\u00a0000` : `Au coût moyen de vos ${c.resultats} : ${montantClair(c.valeur)}`,
      })
  }
  return {
    tuiles: t.tuiles,
    parties: t.parties.map((p) => ({ cle: p.cle, nom: NOM_PARTIE[p.cle], titre: p.titre, detail: p.detail })),
    recos: t.recos.map((r) => ({ titre: r.titre, pourquoi: r.pourquoi })),
    audiences,
    total,
    totalAttendus,
    tuilesRecos,
  }
}

// Le texte validé tel qu'il se garde : sans les calculs de Nigrou ni ce que Rubis n'a pas retrouvé (le lien du rapport le
// lit sans compte : rien d'autre que ce que le client voit ne doit en sortir).
export const pourLeClient = (t: TexteAnalyse): TexteAnalyse => ({
  parties: t.parties.map((p) => ({ cle: p.cle, titre: p.titre, detail: p.detail })),
  recos: t.recos.map((r) => ({ titre: r.titre, pourquoi: r.pourquoi })),
  test: t.test,
  tuiles: t.tuiles,
  cout_moyen: t.cout_moyen,
})
