// Lots de devises (lot 4, 09/12/2026) : chaque achat de dollars ou d'euros garde son coût en DA.
// Les sorties du compte (recharges, frais, Sadaka) vident les lots du plus ancien au plus récent ;
// les budgets Ads des clients prennent aussi leur coût dans les lots, dans le même ordre, au taux facturé figé sur le budget.
import type { Compte, Mouvement } from './tresorerie'

export type Lot = { cle: string; nom: string; date: string; quantite: number; cout: number | null; reste: number }
export type Prise = { lot: string; quantite: number; cout: number | null }
export type Sortie = { id: string; date: string; libelle: string; quantite: number; prises: Prise[] }
// « paye » : ce que les factures du budget ont rapporté ; « factures » : leurs numéros (plusieurs pour un devis payé en tranches).
export type BudgetPourLots = { id: string; nom: string; date: string; quantite: number; taux: number; facture_id?: string | null; paye?: number; factures?: string[] }
export type BudgetLot = BudgetPourLots & { prises: Prise[]; coutTotal: number | null; facture: number; marge: number | null }

const arrondi = (n: number) => Math.round(n * 100) / 100

// Prend une quantité dans les lots, du plus ancien au plus récent ; ce qui manque reste sans lot (coût inconnu).
function prendre(stock: { cle: string; cout: number | null; reste: number }[], quantite: number): Prise[] {
  const prises: Prise[] = []
  let besoin = arrondi(quantite)
  for (const l of stock) {
    if (besoin <= 0) break
    if (l.reste <= 0) continue
    const q = arrondi(Math.min(l.reste, besoin))
    l.reste = arrondi(l.reste - q)
    besoin = arrondi(besoin - q)
    prises.push({ lot: l.cle, quantite: q, cout: l.cout })
  }
  if (besoin > 0) prises.push({ lot: '', quantite: besoin, cout: null })
  return prises
}

export function calculerLots(compte: Compte, mouvements: Mouvement[], budgets: BudgetPourLots[]) {
  // Le départ du compte est un lot sans coût connu ; chaque achat vers ce compte est un lot.
  const achats = mouvements
    .filter((m) => m.genre === 'achat' && m.vers === compte.id && (m.recu ?? 0) > 0 && m.date >= compte.depart_le)
    .sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at))
  const lots: Lot[] = [
    ...(compte.depart > 0 ? [{ cle: 'depart', nom: 'Au départ', date: compte.depart_le, quantite: compte.depart, cout: null, reste: compte.depart }] : []),
    ...achats.map((m, i) => ({ cle: m.id, nom: `Lot ${i + 1}`, date: m.date, quantite: m.recu!, cout: m.montant / m.recu!, reste: m.recu! })),
  ]

  // Les sorties du compte vident les lots (ce qu'il reste en stock).
  const sortiesBrutes = mouvements
    .filter((m) => m.de === compte.id && m.date >= compte.depart_le)
    .sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at))
  const stock = lots.map((l) => ({ ...l }))
  const sorties: Sortie[] = sortiesBrutes.map((m) => ({ id: m.id, date: m.date, libelle: m.libelle || m.genre, quantite: m.montant, prises: prendre(stock, m.montant) }))
  for (const l of lots) l.reste = stock.find((s) => s.cle === l.cle)!.reste

  // Les budgets prennent leur coût dans les lots (copie à part : le stock n'en dépend pas).
  const pourBudgets = lots.map((l) => ({ ...l, reste: l.quantite }))
  const budgetsLots: BudgetLot[] = [...budgets]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((b) => {
      const prises = prendre(pourBudgets, b.quantite)
      const inconnu = prises.some((p) => p.cout === null)
      const coutTotal = inconnu ? null : Math.round(prises.reduce((s, p) => s + p.quantite * p.cout!, 0))
      const facture = Math.round(b.quantite * b.taux)
      return { ...b, prises, coutTotal, facture, marge: coutTotal === null ? null : facture - coutTotal }
    })

  const enStock = arrondi(lots.reduce((s, l) => s + l.reste, 0))
  const connus = lots.filter((l) => l.cout !== null && l.reste > 0)
  const valeur = Math.round(connus.reduce((s, l) => s + l.reste * l.cout!, 0))
  const quantiteConnue = connus.reduce((s, l) => s + l.reste, 0)
  return {
    lots,
    sorties,
    budgets: budgetsLots,
    enStock,
    valeur,
    coutMoyen: quantiteConnue ? valeur / quantiteConnue : null,
    nomsLots: new Map(lots.map((l) => [l.cle, l.nom])),
  }
}
