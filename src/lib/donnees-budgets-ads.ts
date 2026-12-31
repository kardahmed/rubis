// Câblage devis → factures → budget Ads (audit du 30/12/2026, NDO : un budget ads facturé et payé, jamais ouvert, donc
// absent de la fiche et de l'espace du client). Un budget payé d'avance ne naît que si Ahmad l'ouvre : ici, Rubis
// retrouve les factures payées dont le devis porte du budget ads et qui n'ont encore aucun budget, pour le rappeler.
import { avancement } from './ads'
import { calculerBudget, consomme } from './budgets'
import { listerToutesCampagnes } from './donnees'
import { createClient } from './supabase/server'
import type { Budget } from './types'

export type BudgetAOuvrir = {
  client_id: string
  client_nom: string
  facture_id: string
  facture_numero: string
  devis_numero: string
  // Les factures payées du devis, dans l'ordre des numéros.
  factures: string[]
  // Le budget ads et la commission lus dans le devis (en DA), et la commission en % du budget.
  budget: number
  commission: number
  commission_pct: number | null
}

// Une ligne de devis qui est du budget ads : le service « Budget Ads » (code 020306-01), ou « Budget Ads » / « Media buying »
// écrits à la main. Sa commission : « Commission … » ou « Frais de gestion ».
const estBudgetAds = (designation: string, code: string) => code.startsWith('020306-01') || /^\s*(budget\s*ads|media\s*buying|achat\s*m[ée]dia)/i.test(designation)
const estCommission = (designation: string) => /commission|frais\s*de\s*gestion/i.test(designation)

// 33 800 sur 135 150, c'est 25,01 % : un pourcentage à quelques centièmes d'un entier se lit comme cet entier.
const pourcentRond = (x: number) => (Math.abs(x - Math.round(x)) < 0.05 ? Math.round(x) : Math.round(x * 100) / 100)

type FactureVue = { id: string; numero: string; client_id: string; total: number; reste: number; avoir: number; statut: string; devis_id: string | null }

// Le dialogue « Ajouter un budget payé d'avance », pré-rempli : la facture, le budget et la commission du devis.
export const lienBudgetAOuvrir = (a: BudgetAOuvrir) =>
  `/clients/${a.client_id}/budget?facture=${a.facture_id}&budget=${a.budget}${a.commission_pct !== null ? `&commission=${a.commission_pct}` : ''}`

export async function listerBudgetsAOuvrir(clientIds?: string[]): Promise<BudgetAOuvrir[]> {
  const supabase = await createClient()
  const { data: clients, error: e1 } = await supabase.from('clients').select('id,nom,budget_ads').eq('budget_ads', 'avance')
  if (e1) throw new Error(`Lecture des clients : ${e1.message}`)
  const avance = new Map(((clients ?? []) as { id: string; nom: string }[]).filter((c) => !clientIds || clientIds.includes(c.id)).map((c) => [c.id, c.nom]))
  if (avance.size === 0) return []
  const [factures, remplacees, budgets] = await Promise.all([
    supabase.from('factures_vue').select('id,numero,client_id,total,reste,avoir,statut,devis_id').eq('statut', 'validee').not('devis_id', 'is', null),
    supabase.from('factures').select('id').not('remplacee_par', 'is', null),
    supabase.from('budgets').select('facture_id').not('facture_id', 'is', null),
  ])
  if (factures.error) throw new Error(`Lecture des factures : ${factures.error.message}`)
  const horsJeu = new Set(((remplacees.data ?? []) as { id: string }[]).map((f) => f.id))
  const prises = new Set(((budgets.data ?? []) as { facture_id: string }[]).map((b) => b.facture_id))
  const toutes = ((factures.data ?? []) as FactureVue[]).filter((f) => !horsJeu.has(f.id))
  // Par devis : ses factures ; un devis dont une facture a déjà son budget n'a plus rien à ouvrir.
  const parDevis = new Map<string, FactureVue[]>()
  for (const f of toutes) parDevis.set(f.devis_id as string, [...(parDevis.get(f.devis_id as string) ?? []), f])
  const payee = (f: FactureVue) => f.total > 0 && f.reste <= 0 && !f.avoir
  const candidats = [...parDevis.entries()].filter(([, liste]) => !liste.some((f) => prises.has(f.id)) && liste.some((f) => payee(f) && avance.has(f.client_id)))
  if (candidats.length === 0) return []
  const ids = candidats.map(([d]) => d)
  const [lignes, devis] = await Promise.all([
    supabase.from('devis_lignes').select('devis_id,designation,net,services(code)').in('devis_id', ids),
    supabase.from('devis').select('id,numero').in('id', ids),
  ])
  if (lignes.error) throw new Error(`Lecture des lignes de devis : ${lignes.error.message}`)
  const numeroDevis = new Map(((devis.data ?? []) as { id: string; numero: string }[]).map((d) => [d.id, d.numero]))
  type Ligne = { devis_id: string; designation: string; net: number; services: { code: string } | { code: string }[] | null }
  const montants = new Map<string, { budget: number; commission: number }>()
  for (const l of (lignes.data ?? []) as unknown as Ligne[]) {
    const code = (Array.isArray(l.services) ? l.services[0]?.code : l.services?.code) ?? ''
    const m = montants.get(l.devis_id) ?? { budget: 0, commission: 0 }
    if (estBudgetAds(l.designation, code)) m.budget += Number(l.net)
    else if (estCommission(l.designation)) m.commission += Number(l.net)
    montants.set(l.devis_id, m)
  }
  return candidats.flatMap(([d, liste]) => {
    const m = montants.get(d)
    if (!m || m.budget <= 0) return []
    const payees = liste.filter(payee).sort((a, b) => a.numero.localeCompare(b.numero, 'fr'))
    const premiere = payees.find((f) => avance.has(f.client_id))
    if (!premiere) return []
    return [
      {
        client_id: premiere.client_id,
        client_nom: avance.get(premiere.client_id) ?? '',
        facture_id: premiere.id,
        facture_numero: premiere.numero,
        devis_numero: numeroDevis.get(d) ?? '',
        factures: payees.map((f) => f.numero),
        budget: m.budget,
        commission: m.commission,
        commission_pct: m.commission > 0 ? pourcentRond((m.commission / m.budget) * 100) : null,
      },
    ]
  })
}

// Ce qui reste d'un budget : le vrai budget pub (dollars), le dépensé (dollars) et le reste à dépenser ; ce qui est réparti sur
// les campagnes et le reste à répartir ; côté client, le budget consommé et le restant (DA). Les brouillons ne dépensent rien.
export type RestesBudget = { dollars: number; depense: number; aDepenser: number; reparti: number; aRepartir: number; consomme: number; restant: number; campagnes: number }
export async function restesDesBudgets(budgets: Budget[]): Promise<Map<string, RestesBudget>> {
  const ouverts = budgets.filter((b) => b.etat === 'ouvert' || b.etat === 'termine')
  if (ouverts.length === 0) return new Map()
  const ids = new Set(ouverts.map((b) => b.id))
  const campagnes = (await listerToutesCampagnes()).filter((c) => ids.has(c.budget.id))
  const cents = (n: number) => Math.round(n * 100) / 100
  return new Map(
    ouverts.map((b) => {
      const siennes = campagnes.filter((c) => c.budget.id === b.id)
      const depense = cents(siennes.reduce((s, c) => s + (c.etat === 'alancer' ? 0 : avancement(c).depense), 0))
      const reparti = cents(siennes.reduce((s, c) => s + c.budget_usd, 0))
      const { dollars } = calculerBudget({ budget: b.budget, commission_pct: b.commission_pct, part_pct: b.part_pct, taux: b.taux, transaction_pct: b.transaction_pct })
      const conso = consomme(b.budget, dollars, depense)
      return [b.id, { dollars, depense, aDepenser: cents(dollars - depense), reparti, aRepartir: cents(dollars - reparti), consomme: conso, restant: b.budget - conso, campagnes: siennes.length }]
    }),
  )
}
