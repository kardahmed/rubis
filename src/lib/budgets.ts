import { taux as ecrireTaux } from './format'
import type { Budget, Combinaison } from './types'

// Calculs d'un budget Ads (bon de commande ou budget payé d'avance). Montants en dinars entiers, dollars au centime.

export type Leviers = { budget: number; commission_pct: number; part_pct: number; taux: number; transaction_pct: number }

// Taux tout compris : le taux du dollar avec les frais de transaction, au centime.
export const tauxToutCompris = (taux: number, transaction_pct: number) => Math.round(taux * (100 + transaction_pct)) / 100

export function calculerBudget(l: Leviers) {
  // Prix client : le budget, plus la commission par-dessus.
  const commission = Math.round((l.budget * l.commission_pct) / 100)
  const total = l.budget + commission
  // Pour toi seul : le vrai budget pub (la part dépensée en pub), la part gardée, la marge prévue.
  const vrai = Math.round((l.budget * l.part_pct) / 100)
  const garde = l.budget - vrai
  const marge = garde + commission
  const toutCompris = tauxToutCompris(l.taux, l.transaction_pct)
  const dollars = toutCompris > 0 ? Math.round((vrai / toutCompris) * 100) / 100 : 0
  return { commission, total, vrai, garde, marge, toutCompris, dollars }
}

// Le calcul d'un budget enregistré, avec ses leviers figés.
export const calculDe = (b: Pick<Budget, 'budget' | 'commission_pct' | 'part_pct' | 'taux' | 'transaction_pct'>) =>
  calculerBudget({ budget: b.budget, commission_pct: b.commission_pct, part_pct: b.part_pct, taux: b.taux, transaction_pct: b.transaction_pct })

// Ce que j'accepte de dépenser au-delà d'un budget (Ahmad, 17/12/2026 : « jusqu'à 100 DA de plus ») : un budget se consomme
// réellement, la répartition et la dépense peuvent le passer de 100 DA, comptés en dollars de ce budget.
export const MARGE_DA = 100
export const margeUsd = (budget: number, dollars: number) => (budget > 0 && dollars > 0 ? Math.floor(((MARGE_DA * dollars) / budget) * 100) / 100 : 0)

// Budget consommé, au prix convenu avec le client : la part du vrai budget pub dépensée, rapportée au budget vendu.
// Jamais plus que le budget : un dépassement ne se facture pas.
export const consomme = (budget: number, dollars: number, depenseUsd: number) =>
  dollars > 0 ? Math.min(budget, Math.max(0, Math.round((budget * depenseUsd) / dollars))) : 0

// « 25 % + moitié », « 10 % + 80 % » : la commission, puis la part dépensée en pub.
export const nomCombinaison = (c: Pick<Combinaison, 'commission_pct' | 'part_pct'>) =>
  `${ecrireTaux(c.commission_pct)} % + ${Number(c.part_pct) === 50 ? 'moitié' : `${ecrireTaux(c.part_pct)} %`}`

// Nom d'un budget dans les listes : le numéro du bon de commande, ou celui de la facture d'avance.
export const nomBudget = (b: Pick<Budget, 'genre' | 'numero' | 'facture_numero'>) =>
  b.genre === 'bc' ? (b.numero ?? 'Bon de commande') : (b.facture_numero ?? 'Budget payé d’avance')

// « FAC 2026-005 et FAC 2026-006 » : les factures qui paient ensemble un budget payé d'avance.
export const direNumeros = (numeros: string[]) =>
  numeros.length <= 1 ? (numeros[0] ?? '') : `${numeros.slice(0, -1).join(', ')} et ${numeros[numeros.length - 1]}`

export const ETATS_BUDGET: Record<Budget['etat'], string> = {
  attente: 'En attente de ton accord',
  ouvert: 'Ouvert',
  refuse: 'Refusé',
  termine: 'Terminé',
}

// Part d'un montant dans un autre, en pourcentage entier : « 58 % ».
export const partDe = (partie: number, tout: number) => (tout > 0 ? `${Math.round((partie / tout) * 100)} %` : '')
