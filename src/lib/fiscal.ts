// Repères fiscaux de l'auto-entrepreneur. Ce sont des repères : les dates et les montants sont à confirmer
// auprès de la recette des impôts ou d'un comptable. Les taux et les forfaits se règlent dans « Mes informations ».

export const DEMARCHES = ['g12bis', 'g12', 'casnos'] as const
export type Demarche = (typeof DEMARCHES)[number]
export const estDemarche = (v: string): v is Demarche => (DEMARCHES as readonly string[]).includes(v)

// Déclaration prévisionnelle (G12) : au plus tard le 30 juin de l'exercice.
// Quand le délai d'une année est reporté, la date de cette année-là se note ici.
const REPORTS_G12: Record<number, string> = { 2026: '2026-09-30' }
export const limiteG12 = (exercice: number) => REPORTS_G12[exercice] ?? `${exercice}-06-30`

// Déclaration définitive (G12 bis) : au plus tard le 20 janvier de l'année suivante.
export const limiteG12bis = (exercice: number) => `${exercice + 1}-01-20`

// IFU : un pourcentage du chiffre d'affaires encaissé, avec un minimum par an.
export function impot(chiffre: number, taux: number, minimum: number) {
  const calcule = Math.round((chiffre * taux) / 100)
  return { calcule, du: Math.max(minimum, calcule), auMinimum: calcule < minimum }
}

// Part du plafond annuel du statut déjà atteinte, en pourcentage.
export const partPlafond = (chiffre: number, plafond: number) => (plafond > 0 ? Math.round((chiffre / plafond) * 100) : 0)
