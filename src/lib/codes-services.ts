// Services rangés par activité (maquette validée le 10/12/2026) : code = code activité + numéro, par ex. 020306-01.
import type { Activite } from './types'

export const activiteDuCode = (code: string | null | undefined) => (code ?? '').split('-')[0] ?? ''

// Le prochain numéro libre d'une activité : 020306-07 si 01 à 06 existent.
export function prochainCode(activite: string, codes: string[]) {
  const pris = codes.filter((c) => activiteDuCode(c) === activite).map((c) => Number(c.split('-')[1]) || 0)
  return `${activite}-${String(Math.max(0, ...pris) + 1).padStart(2, '0')}`
}

// Le total d'un devis par activité, depuis le code de chaque ligne. Les lignes sans code vont dans « '' ».
export function parActivite(lignes: { code: string; montant: number }[], activites: Activite[]) {
  const total = new Map<string, number>()
  for (const l of lignes) {
    const a = activiteDuCode(l.code)
    const cle = activites.some((x) => x.code === a) ? a : ''
    total.set(cle, (total.get(cle) ?? 0) + l.montant)
  }
  return total
}

// Répartit un montant selon des parts, au dinar près : l'écart d'arrondi va à la plus grande part.
export function repartir(montant: number, parts: number[]) {
  const somme = parts.reduce((s, p) => s + p, 0)
  if (somme <= 0) return parts.map(() => 0)
  const res = parts.map((p) => Math.floor((montant * p) / somme))
  const ecart = montant - res.reduce((s, v) => s + v, 0)
  const i = parts.indexOf(Math.max(...parts))
  res[i] += ecart
  return res
}
