// Projets (décisions du 05/12/2026) : ce que chaque projet a fait rentrer, ce qu'il a coûté, et ce qu'il rapporte.
// Rentré : les paiements des factures du projet (sans le droit de timbre, ni les chèques rejetés).
// Sorti : les dépenses, la pub et les abonnements payés notés dans la trésorerie avec ce projet.
// Les dollars et les euros sont comptés en DA aux taux de « Mes informations ». Une facture ou une sortie sans projet va à l'agence.
// Partie 3 (LLC) : un projet reçoit aussi les paiements des factures de la LLC, avec leurs frais Stripe et ses dépenses.
import { da } from './format'
import type { DeviseCompte } from './tresorerie'

export type Projet = { id: string; nom: string; agence: boolean; created_at: string }
// Une rentrée : le paiement d'une facture, de l'auto-entreprise (en DA) ou de la LLC (en dollars ou en euros).
export type RentreeProjet = { id: string; projet_id: string; date: string; facture_id: string; facture_numero: string; client_nom: string; montant: number; devise: DeviseCompte; llc: boolean; lien: string }
export type SortieProjet = { id: string; projet_id: string; date: string; titre: string; detail: string; compte_nom: string; montant: number; devise: DeviseCompte }
// Les taux de « Mes informations » : 1 $ et 1 € en DA (null tant qu'il ne les a pas saisis).
export type Taux = { usd: number | null; eur: number | null }

export type BilanProjet = {
  projet: Projet
  // Ce qui est rentré, en DA (les dollars et les euros convertis quand leur taux est saisi).
  rentre: number
  // Dont ce qui vient de la LLC, en DA.
  parLlc: number
  // Ce qui est sorti, en DA.
  sorti: number
  dollars: number
  euros: number
  // Des dollars ou des euros n'ont pas pu être convertis : leur taux n'est pas saisi.
  sansTaux: boolean
  resultat: number
}

// En DA : un montant en dollars ou en euros au taux de « Mes informations » ; sans taux, rien (null).
export const enDa = (montant: number, devise: DeviseCompte, taux: Taux) => (devise === 'DZD' ? montant : devise === 'USD' ? (taux.usd ? Math.round(montant * taux.usd) : null) : taux.eur ? Math.round(montant * taux.eur) : null)
export const sortieEnDa = (s: SortieProjet, taux: Taux) => enDa(s.montant, s.devise, taux)
export const rentreeEnDa = (r: RentreeProjet, taux: Taux) => enDa(r.montant, r.devise, taux)

const centimes = (n: number) => Math.round(n * 100) / 100
export const bilanProjet = (projet: Projet, rentrees: RentreeProjet[], sorties: SortieProjet[], taux: Taux): BilanProjet => {
  const siennes = sorties.filter((s) => s.projet_id === projet.id)
  const entrees = rentrees.filter((r) => r.projet_id === projet.id)
  const rentre = entrees.reduce((t, r) => t + (rentreeEnDa(r, taux) ?? 0), 0)
  const parLlc = entrees.filter((r) => r.llc).reduce((t, r) => t + (rentreeEnDa(r, taux) ?? 0), 0)
  const sorti = siennes.reduce((t, s) => t + (sortieEnDa(s, taux) ?? 0), 0)
  const dollars = centimes(siennes.filter((s) => s.devise === 'USD').reduce((t, s) => t + s.montant, 0))
  const euros = centimes(siennes.filter((s) => s.devise === 'EUR').reduce((t, s) => t + s.montant, 0))
  const sansTaux = [...entrees, ...siennes].some((x) => x.devise !== 'DZD' && enDa(x.montant, x.devise, taux) === null)
  return { projet, rentre, parLlc, sorti, dollars, euros, sansTaux, resultat: rentre - sorti }
}

// Ce qu'un projet rapporte, avec son signe.
export const avecSigne = (n: number) => (n > 0 ? `+ ${da(n)}` : n < 0 ? `− ${da(-n)}` : da(0))

// La phrase sur les taux, sous les projets.
export const phraseTaux = (taux: Taux) => {
  const nombre = (n: number) => String(n).replace('.', ',')
  if (taux.usd && taux.eur) return `Les dollars et les euros sont comptés au taux de « Mes informations » : 1 $ = ${nombre(taux.usd)} DA, 1 € = ${nombre(taux.eur)} DA.`
  if (taux.usd) return `Les dollars sont comptés au taux de « Mes informations » : 1 $ = ${nombre(taux.usd)} DA. Saisis aussi le taux de l’euro pour compter les euros.`
  if (taux.eur) return `Les euros sont comptés au taux de « Mes informations » : 1 € = ${nombre(taux.eur)} DA. Saisis aussi le taux du dollar pour compter les dollars.`
  return 'Saisis le taux du dollar et celui de l’euro dans « Mes informations » pour compter en DA ce qui est en devises.'
}
