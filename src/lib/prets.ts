// Prêts (maquette validée le 06/12/2026) : l'argent prêté, ce qu'on a rendu, ce qui reste.
// Un prêt sort de son argent à lui : il ne compte ni dans le chiffre d'affaires, ni dans l'argent du travail.
import { da } from './format'
import { enDa, type Taux } from './projets'
import type { DeviseCompte } from './tresorerie'

export type Pret = {
  id: string
  qui: string
  devise: DeviseCompte
  montant: number
  // Le jour du prêt, s'il a été saisi.
  date: string | null
  note: string
  created_at: string
  rendu: number
  reste: number
  // Le jour du dernier remboursement.
  dernier: string | null
}

export const rembourse = (p: Pret) => p.reste <= 0

// Ce qu'on te doit, ou ce qu'on t'a rendu : en DA (les devises au taux de « Mes informations »),
// le détail par monnaie, et les devises qu'on ne peut pas compter faute de taux.
export type Somme = { da: number; parDevise: Record<DeviseCompte, number>; sansTaux: boolean }

export const sommer = (prets: Pret[], cle: 'reste' | 'rendu', taux: Taux): Somme => {
  const parDevise: Record<DeviseCompte, number> = { DZD: 0, USD: 0, EUR: 0 }
  let total = 0
  let sansTaux = false
  for (const p of prets) {
    const n = p[cle]
    if (n <= 0) continue
    parDevise[p.devise] = Math.round((parDevise[p.devise] + n) * 100) / 100
    const converti = enDa(n, p.devise, taux)
    if (converti === null) sansTaux = true
    else total += converti
  }
  return { da: total, parDevise, sansTaux }
}

// « 200 000 DA et 1 500,00 $ » : chaque monnaie à part, dans l'ordre DA, dollars, euros.
export const detailDevises = (s: Somme, enDevise: (n: number, d: DeviseCompte) => string) => {
  const parties = (['DZD', 'USD', 'EUR'] as DeviseCompte[]).filter((d) => s.parDevise[d] > 0).map((d) => enDevise(s.parDevise[d], d))
  if (parties.length === 0) return ''
  return parties.length === 1 ? parties[0] : `${parties.slice(0, -1).join(', ')} et ${parties[parties.length - 1]}`
}

export const totalDa = (s: Somme) => da(s.da)
