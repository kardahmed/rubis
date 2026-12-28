// Résultats réels (ligne 8, maquettes validées le 15/12/2026) : les rendez-vous, les ventes et le chiffre d'affaires d'un budget,
// mois par mois. Le budget consommé est celui du bilan : au prix convenu avec le client. Ce fichier ne lit rien : il calcule.

export type MoisReel = {
  // Le premier jour du mois : « 2026-12-01 ».
  mois: string
  // Ce que la pub a coûté ce mois-là, en dollars (jamais donné au client), et le budget consommé au prix convenu, en dinars.
  dollars: number | null
  consomme: number
  // Ce que Meta a compté, quand un seul genre de résultat se compte ce mois-là.
  resultats: number | null
  resultat_type: string
  // Ce qui a été saisi ; vide tant que le mois n'est pas saisi.
  rendez_vous: number | null
  ventes: number | null
  chiffre_affaires: number | null
  saisi_par: 'moi' | 'client' | null
  saisi_le: string | null
}
export type ResultatsReels = { qui: 'moi' | 'client'; budget: number; mois: MoisReel[] }

const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
// « Décembre 2026 », et « décembre » dans une phrase.
export const nomMois = (mois: string) => `${MOIS[Number(mois.slice(5, 7)) - 1]} ${mois.slice(0, 4)}`
export const moisCourt = (mois: string) => MOIS[Number(mois.slice(5, 7)) - 1].toLowerCase()
export const moisDe = (jour: string) => `${jour.slice(0, 7)}-01`

// Le coût par vente (ou par rendez-vous) : le budget consommé, divisé. Et le retour : le chiffre d'affaires pour 1 DA de pub.
export const coutPar = (consomme: number, n: number | null) => (n && n > 0 && consomme > 0 ? Math.round(consomme / n) : null)
export const retour = (consomme: number, chiffre: number | null) => (chiffre && chiffre > 0 && consomme > 0 ? Math.round(chiffre / consomme) : null)
// « 2,70 DA » : ce que rapporte 1 DA de pub, au centime (page « Vos résultats » du rapport, 27/12/2026).
export const retourDa = (n: number) => `${n.toFixed(2).replace('.', ',')}\u00a0DA`

// Le total : seuls les mois saisis comptent pour le coût par vente et le retour, sinon un mois sans saisie le fausserait.
export function totaliser(mois: MoisReel[]) {
  const saisis = mois.filter((m) => m.saisi_le !== null)
  const somme = (liste: MoisReel[], de: (m: MoisReel) => number | null) => liste.reduce((s, m) => s + (de(m) ?? 0), 0)
  const types = new Set(mois.filter((m) => (m.resultats ?? 0) > 0).map((m) => m.resultat_type))
  const consommeSaisi = somme(saisis, (m) => m.consomme)
  return {
    consomme: somme(mois, (m) => m.consomme),
    consommeSaisi,
    dollars: mois.some((m) => m.dollars === null) ? null : somme(mois, (m) => m.dollars),
    // Les résultats de Meta s'additionnent quand tous les mois comptent la même chose.
    resultats: types.size === 1 ? somme(mois, (m) => m.resultats) : null,
    resultat_type: types.size === 1 ? [...types][0] : '',
    rendez_vous: somme(saisis, (m) => m.rendez_vous),
    ventes: somme(saisis, (m) => m.ventes),
    chiffre_affaires: somme(saisis, (m) => m.chiffre_affaires),
    saisis: saisis.length,
  }
}

// Les mois qui peuvent se saisir : ceux où la pub a dépensé ou qui sont déjà saisis, et le mois en cours ; le plus récent d'abord.
export function moisSaisissables(mois: MoisReel[], jour: string) {
  const courant = moisDe(jour)
  const liste = mois.map((m) => ({ mois: m.mois, consomme: m.consomme, rendez_vous: m.rendez_vous, ventes: m.ventes, chiffre_affaires: m.chiffre_affaires }))
  if (!liste.some((m) => m.mois === courant)) liste.push({ mois: courant, consomme: 0, rendez_vous: null, ventes: null, chiffre_affaires: null })
  return liste.filter((m) => m.mois <= courant).sort((a, b) => b.mois.localeCompare(a.mois))
}
