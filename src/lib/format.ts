// Montants en dinars : une espace insécable entre les milliers et avant « DA » (288 000 DA).
const NB = ' '

export const nombre = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NB)
export const da = (n: number) => `${nombre(n)}${NB}DA`

// Lit un montant saisi (« 180 000 », « 180000 DA ») et rend un entier positif.
export const lireMontant = (v: FormDataEntryValue | string | null | undefined) => {
  const chiffres = String(v ?? '').replace(/[^\d]/g, '')
  return chiffres ? Math.min(parseInt(chiffres, 10), 2_000_000_000) : 0
}

// Lit un nombre à virgule saisi (« 1,5 ») et le borne.
export const lireDecimal = (v: FormDataEntryValue | null, defaut: number, max = 100) => {
  const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : defaut
}

export const lireEntier = (v: FormDataEntryValue | null, defaut: number, max = 100000) => {
  const n = parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10)
  return Number.isFinite(n) ? Math.min(n, max) : defaut
}

export const texte = (v: FormDataEntryValue | null, max = 300) => String(v ?? '').trim().slice(0, max)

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
