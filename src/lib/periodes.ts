// Périodes communes (Media buying, Media planning, Factures) : raccourcis et dates choisies (15/12/2026).
import { aujourdhui } from './calculs'

export type Periode = { cle: string; label: string; depuis: string | null; jusqua: string }

const decale = (jour: string, n: number) => {
  const d = new Date(`${jour}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
// Lundi de la semaine d'un jour.
const lundi = (jour: string) => decale(jour, -((new Date(`${jour}T00:00:00Z`).getUTCDay() + 6) % 7))

export const RACCOURCIS: { groupe: string; liste: string[] }[] = [
  { groupe: 'Utilisation récente', liste: ['auj-hier', ''] },
  { groupe: 'Populaires', liste: ['hier', 'auj', '7'] },
  { groupe: '', liste: ['14', '28', '30', 'semaine', 'semaine-der', 'mois', 'mois-der', 'trimestre', 'annee'] },
]
export const CLES = RACCOURCIS.flatMap((g) => g.liste)

const estDate = (v: string | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v)

// Une période depuis l'adresse : un raccourci (periode=30) ou des dates choisies (du=…&au=…).
export function periodeDe(cle: string, du?: string, au?: string, jour = aujourdhui()): Periode {
  if (estDate(du) && estDate(au) && du <= au) return { cle: 'dates', label: 'Dates choisies', depuis: du, jusqua: au }
  const hier = decale(jour, -1)
  switch (cle) {
    case 'auj-hier':
      return { cle, label: 'Aujourd’hui et hier', depuis: hier, jusqua: jour }
    case 'hier':
      return { cle, label: 'Hier', depuis: hier, jusqua: hier }
    case 'auj':
      return { cle, label: 'Aujourd’hui', depuis: jour, jusqua: jour }
    case '7':
    case '14':
    case '28':
    case '30':
      return { cle, label: `${cle} derniers jours`, depuis: decale(jour, -(Number(cle) - 1)), jusqua: jour }
    case 'semaine':
      return { cle, label: 'Cette semaine', depuis: lundi(jour), jusqua: jour }
    case 'semaine-der':
      return { cle, label: 'Semaine dernière', depuis: decale(lundi(jour), -7), jusqua: decale(lundi(jour), -1) }
    case 'mois':
      return { cle, label: 'Ce mois-ci', depuis: `${jour.slice(0, 8)}01`, jusqua: jour }
    case 'mois-der': {
      const fin = decale(`${jour.slice(0, 8)}01`, -1)
      return { cle, label: 'Mois dernier', depuis: `${fin.slice(0, 8)}01`, jusqua: fin }
    }
    case 'trimestre': {
      // Ce trimestre (encaissements, 30/12/2026) : du 1er jour de son premier mois à aujourd'hui.
      const debut = Math.floor((Number(jour.slice(5, 7)) - 1) / 3) * 3 + 1
      return { cle, label: 'Ce trimestre', depuis: `${jour.slice(0, 4)}-${String(debut).padStart(2, '0')}-01`, jusqua: jour }
    }
    case 'annee':
      // Toute l'année, jusqu'au 31 décembre : une facture rattachée à l'année y compte (14/12/2026).
      return { cle, label: 'Cette année', depuis: `${jour.slice(0, 4)}-01-01`, jusqua: `${jour.slice(0, 4)}-12-31` }
    default:
      return { cle: '', label: 'Maximum', depuis: null, jusqua: jour }
  }
}

// Les paramètres d'adresse d'une période : periode=30, ou du=…&au=… pour des dates choisies.
export const paramsPeriode = (p: Periode): [string, string][] =>
  p.cle === 'dates' && p.depuis ? [['du', p.depuis], ['au', p.jusqua]] : p.cle ? [['periode', p.cle]] : []

// Deux dates dites court : « 2 – 8 déc. », ou « 28 nov. – 4 déc. » à cheval sur deux mois (l'année seulement si elle change).
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
export function direDates(du: string, au: string) {
  const [a1, m1, j1] = du.split('-').map(Number)
  const [a2, m2, j2] = au.split('-').map(Number)
  if (du === au) return `${j1} ${MOIS_COURTS[m1 - 1]}`
  if (a1 === a2 && m1 === m2) return `${j1} – ${j2} ${MOIS_COURTS[m2 - 1]}`
  return `${j1} ${MOIS_COURTS[m1 - 1]}${a1 === a2 ? '' : ` ${a1}`} – ${j2} ${MOIS_COURTS[m2 - 1]}${a1 === a2 ? '' : ` ${a2}`}`
}
