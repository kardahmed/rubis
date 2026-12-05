import type { Devise } from './types'
// Montants en dinars : une espace insécable entre les milliers et avant « DA » (288 000 DA).
const NB = ' '

export const nombre = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NB)
export const da = (n: number) => `${nombre(n)}${NB}DA`
// Dollars à deux décimales : « 1 234,50 $ ».
export const usd = (n: number) =>
  `${(Math.round(n * 100) / 100)
    .toFixed(2)
    .replace('.', ',')
    .replace(/\B(?=(\d{3})+(?!\d))/g, NB)}${NB}$`
export const enDevise = (n: number, devise: Devise) => (devise === 'USD' ? usd(n) : da(n))
// Converti en DA : null tant que le taux du dollar n'est pas saisi.
export const versDa = (n: number, devise: Devise, taux: number | null) => (devise === 'USD' ? (taux ? Math.round(n * taux) : null) : Math.round(n))
// Montant saisi avec ou sans centimes (« 19,08 », « 1 250.5 »), arrondi au centime.
export const lireCentimes = (v: FormDataEntryValue | string | null | undefined) => {
  const n = parseFloat(
    String(v ?? '')
      .replace(/[\s\u00a0\u202f]/g, '')
      .replace(',', '.')
      .replace(/[^\d.]/g, ''),
  )
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n * 100) / 100, 2_000_000_000) : 0
}
// Affichage d'un montant à centimes dans un champ (« 19,08 », « 1 250 »).
export const saisieCentimes = (n: number) => (Number.isInteger(n) ? nombre(n) : n.toFixed(2).replace('.', ','))

// Lit un montant saisi (« 180 000 », « 180000 DA ») et rend un entier positif.
// « 500 000.00 » ou « 500 000,00 » : les centimes ne comptent pas. « 500.000 » reste 500 000.
export const lireMontant = (v: FormDataEntryValue | string | null | undefined) => {
  const saisi = String(v ?? '').replace(/[^\d.,]/g, '')
  const decoupe = saisi.match(/^(\d+)[.,]\d{1,2}$/)
  const chiffres = decoupe ? decoupe[1] : saisi.replace(/[^\d]/g, '')
  return chiffres ? Math.min(parseInt(chiffres, 10), 2_000_000_000) : 0
}

// Lit un nombre à virgule saisi (« 1,5 ») et le borne.
export const lireDecimal = (v: FormDataEntryValue | null, defaut: number, max = 100) => {
  const n = parseFloat(
    String(v ?? '')
      .replace(/\s/g, '')
      .replace(',', '.'),
  )
  return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : defaut
}

export const lireEntier = (v: FormDataEntryValue | null, defaut: number, max = 100000) => {
  const n = parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10)
  return Number.isFinite(n) ? Math.min(n, max) : defaut
}

// Texte saisi : sans caractères de contrôle invisibles (sauf retour à la ligne et tabulation), rogné et borné.
export const texte = (v: FormDataEntryValue | null, max = 300) =>
  String(v ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    .slice(0, max)
// Un nombre saisi ne contient que des chiffres, des espaces, un point ou une virgule. Vide, il est accepté.
export const estNombre = (v: FormDataEntryValue | null) => /^[\d\s\u00a0\u202f.,]*$/.test(String(v ?? '').replace(/\s*(DA|\$)\s*$/i, ''))
// Un lien saisi : https:// au début, sans espace.
export const estLien = (v: string) => /^https:\/\/[^\s<>"']+$/i.test(v)

// Affiche un taux sans zéro inutile, avec une virgule (1,5).
export const taux = (n: number) => String(Number(n)).replace('.', ',')

// Valeurs saisies dans un formulaire, renvoyées avec le résultat pour qu'il les garde affichées.
export const saisies = (formData: FormData) => {
  const valeurs: Record<string, string> = {}
  formData.forEach((v, k) => {
    if (typeof v === 'string' && !k.startsWith('$')) valeurs[k] = v
  })
  return valeurs
}
