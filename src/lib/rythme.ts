// Rythme des budgets (ligne 6, maquette validée le 15/12/2026) : ce qui reste d'un budget, et la date où il sera fini
// au rythme des 7 derniers jours. Rien ne s'arrête tout seul : un budget peut donc être dépassé. Ce fichier ne lit rien.

export type EtatRythme = 'depasse' | 'bientot' | 'rythme' | 'arret'
export type Rythme = {
  // Part du budget dépensée, en pourcentage entier, et ce qui reste (négatif : dépassé).
  pct: number
  reste: number
  // La dépense moyenne des 7 derniers jours entiers.
  parJour: number
  etat: EtatRythme
  // Dans le rythme ou bientôt fini : la date de fin prévue, et dans combien de jours.
  fin: string | null
  dans: number | null
  // Dépassé : le jour où la dépense a passé le budget, s'il est dans les 60 derniers jours.
  finiLe: string | null
  // À l'arrêt : depuis combien de jours rien n'est dépensé (null : rien depuis plus de 60 jours, ou jamais).
  sansDepense: number | null
}

const cents = (n: number) => Math.round(n * 100) / 100
const plus = (jour: string, n: number) => new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
export const joursEntre = (de: string, a: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86400000)

// « budget » et « depense » en dollars ; « sept » : la dépense des 7 derniers jours entiers ; « jours » : la dépense de chaque
// jour récent où il y en a eu, du plus ancien au plus récent ; « seuil » : l'alerte part ce nombre de jours avant la fin.
export function calculerRythme(budget: number, depense: number, sept: number, jours: [string, number][], jour: string, seuil: number): Rythme {
  const reste = cents(budget - depense)
  const parJour = cents(Math.max(sept, 0) / 7)
  const base = { pct: budget > 0 ? Math.round((depense / budget) * 100) : 0, reste, parJour, fin: null, dans: null, finiLe: null, sansDepense: null }
  if (reste < 0) {
    // On remonte les jours : le budget a été passé le jour où le cumul l'a franchi.
    let cumul = depense
    for (const [j, d] of [...jours].reverse()) {
      if (cumul - d <= budget) return { ...base, etat: 'depasse', finiLe: j }
      cumul -= d
    }
    return { ...base, etat: 'depasse' }
  }
  if (parJour <= 0) {
    const dernier = jours.filter(([, d]) => d > 0).pop()?.[0]
    return { ...base, etat: 'arret', sansDepense: dernier ? Math.max(joursEntre(dernier, jour), 0) : null }
  }
  const dans = Math.floor(reste / parJour)
  return { ...base, etat: dans < seuil ? 'bientot' : 'rythme', fin: plus(jour, dans), dans }
}

export const ETATS_RYTHME: Record<EtatRythme, [string, string]> = { depasse: ['alerte', 'Dépassé'], bientot: ['attention', 'Bientôt fini'], rythme: ['ok', 'Dans le rythme'], arret: ['', 'À l’arrêt'] }

// « dans 3 jours », « demain », « aujourd'hui », « hier », « il y a 4 jours ».
export const direDans = (n: number) => (n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : n === -1 ? 'hier' : n > 0 ? `dans ${n} jours` : `il y a ${-n} jours`)

// L'alerte du bloc, et du point du matin : « 1 budget finit dans moins de 7 jours, 1 budget est dépassé. » Vide : rien à signaler.
export function phraseAlerte(etats: EtatRythme[], seuil: number) {
  const b = etats.filter((e) => e === 'bientot').length
  const d = etats.filter((e) => e === 'depasse').length
  const dire = (n: number, un: string, plusieurs: string) => `${n} budget${n > 1 ? 's' : ''} ${n > 1 ? plusieurs : un}`
  return [b ? dire(b, `finit dans moins de ${seuil} jours`, `finissent dans moins de ${seuil} jours`) : '', d ? dire(d, 'est dépassé', 'sont dépassés') : ''].filter(Boolean).join(', ')
}
