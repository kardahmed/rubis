// Nigrou analyste : ce que Rubis affiche d'un dossier sans passer par l'IA (les quatre chiffres du haut, la période).
// Ce fichier ne lit rien : il calcule.
import type { Chiffre } from '@/components/ui'
import { nombre, usd } from './format'
import type { Dossier } from './nigrou-analyse'
import { direCout, familleDe } from './reperes'

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const jourDit = (iso: string, annee: boolean) => `${Number(iso.slice(8, 10)) === 1 ? '1er' : Number(iso.slice(8, 10))} ${MOIS[Number(iso.slice(5, 7)) - 1]}${annee ? ` ${iso.slice(0, 4)}` : ''}`
// « du 15 juin au 15 août 2026 » : l'année une fois quand c'est la même.
export const periodeDite = (du: string, au: string) => (du === au ? `le ${jourDit(du, true)}` : `du ${jourDit(du, du.slice(0, 4) !== au.slice(0, 4))} au ${jourDit(au, true)}`)
const n = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0)) || 0
const liste = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : [])
const majuscule = (t: string) => (t ? `${t[0].toUpperCase()}${t.slice(1)}` : t)

// Les quatre chiffres du haut : calculés par Rubis sur le dossier, jamais écrits par l'IA.
export function tuilesDe(d: Dossier, avecBudget: boolean): Chiffre[] {
  const t = (d.total ?? {}) as Record<string, unknown>
  const depense = n(t.depense)
  const utile = n(t.depense_des_campagnes_a_resultat)
  const resultats = n(t.resultats)
  const type = String(d.resultat_type ?? '')
  const nom = String(d.resultat_nom ?? '')
  const appels = /click_to_call/.test(type)
  const campagnes = liste(d.campagnes)
  const reste = Math.round((depense - utile) * 100) / 100
  const autres = [...new Set(campagnes.filter((c) => c.resultat_type !== type && n(c.depense) > 0).map((c) => String(c.objectif ?? '').toLowerCase()))]
  const periode = (d.periode ?? {}) as { du?: string | null; au?: string | null }
  const repere = d.repere_du_resultat as { cout?: string; note?: string | null } | null | undefined
  const unite = appels ? 'l’appel' : (repere?.cout ?? familleDe(type)?.unite ?? 'par résultat')
  const ventes = (d.ventes ?? {}) as { saisies?: boolean; ventes?: number; retour?: number | null }
  const vise = n(d.retour_vise)

  const tuiles: Chiffre[] = [
    {
      label: 'Dépensé',
      valeur: usd(depense),
      note: resultats > 0 && reste >= 0.01 ? `${usd(utile)} pour les ${nom}, ${usd(reste)} ${autres.length === 1 && autres[0] ? `en ${autres[0]}` : 'pour le reste'}` : `${campagnes.length} campagne${campagnes.length > 1 ? 's' : ''}`,
    },
    type && resultats > 0
      ? { label: appels ? 'Appels lancés' : majuscule(nom), valeur: nombre(resultats), note: `${direCout(utile / resultats)} ${unite}${repere?.note ? ` · ton repère maison dit : ${repere.note}` : ''}` }
      : { label: 'Résultats', valeur: '—', note: 'Ces campagnes ne comptent ni appel, ni message, ni prospect' },
  ]
  const a60 = n(t.appels_60s)
  const lances = n(t.appels)
  if (appels && lances > 0) tuiles.push({ label: 'Appels d’une minute', valeur: nombre(a60), note: a60 > 0 ? `${Math.round((a60 / lances) * 100)} % des appels · ${direCout(utile / a60)} l’appel` : 'Aucun appel n’a duré une minute' })
  else tuiles.push({ label: campagnes.length > 1 ? 'Campagnes' : 'Campagne', valeur: String(campagnes.length), note: periode.du && periode.au ? majuscule(periodeDite(periode.du, periode.au)) : 'Rien de dépensé' })
  tuiles.push(
    ventes.saisies
      ? { label: 'Ventes', valeur: nombre(n(ventes.ventes)), note: ventes.retour ? `Retour : × ${ventes.retour}${vise ? ` · visé : × ${String(vise).replace('.', ',')}` : ' · pas de retour visé'}` : 'Chiffre d’affaires non saisi' }
      : { label: 'Ventes', valeur: 'Non saisies', note: avecBudget ? 'Le client peut les saisir dans son espace' : 'Elles se saisissent une fois ces campagnes attribuées' },
  )
  return tuiles
}
