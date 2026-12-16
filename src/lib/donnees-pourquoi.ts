import { lireTauxDuJour, toutes } from './donnees-buying'
import { nombre } from './format'
import type { Periode } from './periodes'
import type { Sommes } from './pourquoi'
import { createClient } from './supabase/server'

// « Pourquoi le coût a bougé » (ligne 5) : les chiffres de chaque jour des deux périodes, pour une campagne, un ad set ou une pub,
// et ce qui a été changé pendant la période d'après le journal de Meta.

export type JourCout = Sommes & { jour: string }
export type Changement = { jour: string; texte: string }
export type Pourquoi = { nom: string; devise: string; enDollars: boolean; type: string; jours: JourCout[]; changements: Changement[] }

const TABLES = { campagne: ['meta_campagnes', 'campagne_id'], adset: ['meta_adsets', 'adset_id'], ad: ['meta_ads', 'ad_id'] } as const
const decaler = (jour: string, n: number) => new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
const tronquer = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

// Une valeur du journal, dite court. Un montant arrive en centimes avec sa devise.
function dire(v: unknown, details: Record<string, unknown>): string {
  if (v === null || v === undefined || v === '') return ''
  if (typeof v === 'number') return details.type === 'payment_amount' ? `${(v / 100).toFixed(2).replace('.', ',')} ${typeof details.currency === 'string' ? details.currency : ''}`.trim() : nombre(v)
  if (typeof v === 'string') return v.length <= 60 && !/^https?:/.test(v) ? (CODES[v] ?? (/^[A-Z][A-Z0-9_]+$/.test(v) ? v.toLowerCase().replace(/_/g, ' ') : v)) : ''
  return ''
}
// Quelques codes que Meta laisse tels quels dans son journal.
const CODES: Record<string, string> = {
  LOWEST_COST_BID_STRATEGY: 'coût le plus bas',
  LOWEST_COST_WITHOUT_CAP: 'volume le plus élevé',
  LOWEST_COST_WITH_BID_CAP: 'plafond d’enchère',
  COST_CAP: 'objectif de coût par résultat',
  LOWEST_COST_WITH_MIN_ROAS: 'retour minimum sur la dépense',
}
// Ce que Rubis ne répète pas : la facturation du compte, la première diffusion, les audiences qui se mettent à jour toutes seules,
// et les pubs qui sortent de l'examen de Meta.
const BRUIT = new Set(['ad_account_billing_charge', 'first_delivery_event', 'update_audience'])
const OBJETS: Record<string, [string, string]> = { CAMPAIGN_GROUP: ['campagne', 'campagnes'], CAMPAIGN: ['ad set', 'ad sets'], ADGROUP: ['pub', 'pubs'] }

type Entree = { quand: string; type: string; libelle: string; objet_nom: string; objet_type: string; details: Record<string, unknown> | null }
export function direChangements(entrees: Entree[], fuseau = 'Africa/Algiers'): Changement[] {
  const jourDe = (quand: string) => new Intl.DateTimeFormat('en-CA', { timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(quand))
  const groupes = new Map<string, { jour: string; libelle: string; suite: string; noms: string[]; objet: string }>()
  for (const e of entrees) {
    const d = e.details ?? {}
    const ancien = dire(d.old_value, d)
    const nouveau = dire(d.new_value, d)
    if (BRUIT.has(e.type) || ancien.startsWith('En attente')) continue
    const suite = ancien && nouveau ? `${ancien} → ${nouveau}` : nouveau && /name|status|goal|strategy/.test(e.type) ? nouveau : ''
    const jour = jourDe(e.quand)
    const cle = [jour, e.type, suite].join('|')
    const g = groupes.get(cle) ?? { jour, libelle: e.libelle || e.type.replace(/_/g, ' '), suite, noms: [], objet: e.objet_type }
    if (e.objet_nom && !g.noms.includes(e.objet_nom)) g.noms.push(e.objet_nom)
    groupes.set(cle, g)
  }
  return [...groupes.values()]
    .sort((a, b) => a.jour.localeCompare(b.jour))
    .slice(0, 10)
    .map((g) => {
      const qui = g.noms.length === 1 ? `« ${tronquer(g.noms[0], 60)} »` : g.noms.length > 1 ? `${g.noms.length} ${OBJETS[g.objet]?.[1] ?? 'éléments'}` : ''
      return { jour: g.jour, texte: `${g.libelle}${qui ? ` : ${qui}` : ''}${g.suite ? `${qui ? ', ' : ' : '}${g.suite}` : ''}.` }
    })
}

export async function lirePourquoi(niveau: 'campagne' | 'adset' | 'ad', id: string, periode: Periode, avant: Periode): Promise<Pourquoi | null> {
  if (!periode.depuis || !avant.depuis) return null
  const supabase = await createClient()
  const [table, colonne] = TABLES[niveau]
  const { data: objet } = await supabase.from(table).select(niveau === 'campagne' ? 'id,nom,compte_id' : niveau === 'adset' ? 'id,nom,compte_id,campagne_id' : 'id,nom,compte_id,campagne_id,adset_id').eq('id', id).maybeSingle()
  if (!objet) return null
  const o = objet as unknown as { id: string; nom: string; compte_id: string; campagne_id?: string; adset_id?: string }
  const { data: compte } = await supabase.from('meta_comptes').select('devise,fuseau').eq('id', o.compte_id).maybeSingle()
  const devise = (compte as { devise?: string } | null)?.devise ?? 'USD'
  const fuseau = (compte as { fuseau?: string } | null)?.fuseau || 'Africa/Algiers'

  type Ligne = { jour: string; depense: number; impressions: number; clics: number; clics_lien: number; resultats: number | null; resultat_type: string }
  const [lignes, tauxDu] = await Promise.all([
    toutes<Ligne>('Lecture des chiffres par jour', (de, a) => supabase.from('meta_jours').select('jour,depense,impressions,clics,clics_lien,resultats,resultat_type').eq(colonne, id).gte('jour', avant.depuis!).lte('jour', periode.jusqua).order('jour').order('ad_id').range(de, a)),
    lireTauxDuJour(devise === 'USD' ? [] : [devise], avant.depuis, periode.jusqua),
  ])
  // En dollars si chaque jour dépensé a son taux ; sinon dans la devise du compte, pour les deux périodes.
  const enDollars = devise === 'USD' || lignes.every((l) => !(Number(l.depense) > 0) || tauxDu(devise, l.jour) !== null)
  const parJour = new Map<string, JourCout>()
  let type = ''
  for (const l of lignes) {
    const j = parJour.get(l.jour) ?? { jour: l.jour, depense: 0, impressions: 0, clics: 0, clics_lien: 0, resultats: 0 }
    const depense = Number(l.depense)
    j.depense += devise === 'USD' || !enDollars ? depense : depense * (tauxDu(devise, l.jour) ?? 0)
    j.impressions += Number(l.impressions)
    j.clics += Number(l.clics)
    j.clics_lien += Number(l.clics_lien)
    j.resultats += Number(l.resultats ?? 0)
    if (!type && l.resultats !== null && l.resultat_type) type = l.resultat_type
    parJour.set(l.jour, j)
  }

  // Le journal : la campagne, ses ad sets et ses pubs (ou, pour un ad set ou une pub, ce qui est au-dessus et en dessous).
  const campagne = niveau === 'campagne' ? id : (o.campagne_id ?? '')
  const [adsets, ads] = await Promise.all([
    niveau === 'ad' ? Promise.resolve([o.adset_id ?? '']) : niveau === 'adset' ? Promise.resolve([id]) : supabase.from('meta_adsets').select('id').eq('campagne_id', id).limit(1000).then((r) => ((r.data ?? []) as { id: string }[]).map((x) => x.id)),
    niveau === 'ad' ? Promise.resolve([id]) : supabase.from('meta_ads').select('id').eq(niveau === 'adset' ? 'adset_id' : 'campagne_id', id).limit(1000).then((r) => ((r.data ?? []) as { id: string }[]).map((x) => x.id)),
  ])
  const objets = [...new Set([campagne, ...adsets, ...ads].filter(Boolean))]
  const entrees: Entree[] = []
  for (let k = 0; k < objets.length; k += 150) {
    const { data } = await supabase
      .from('meta_journal')
      .select('quand,type,libelle,objet_nom,objet_type,details')
      .in('objet_id', objets.slice(k, k + 150))
      // Un jour de marge de chaque côté : le tri par jour, à l'heure du compte, se fait ensuite.
      .gte('quand', `${decaler(periode.depuis, -1)}T00:00:00Z`)
      .lte('quand', `${decaler(periode.jusqua, 1)}T23:59:59Z`)
      .order('quand')
      .limit(500)
    entrees.push(...((data ?? []) as Entree[]))
  }
  const changements = direChangements(entrees, fuseau).filter((c) => c.jour >= periode.depuis! && c.jour <= periode.jusqua)
  return { nom: o.nom, devise, enDollars, type, jours: [...parJour.values()].sort((a, b) => a.jour.localeCompare(b.jour)), changements }
}
