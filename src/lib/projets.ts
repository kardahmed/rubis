// Projets (décisions du 05/12/2026) : ce que chaque projet a fait rentrer, ce qu'il a coûté, et ce qu'il rapporte.
// Rentré : les paiements des factures du projet (sans le droit de timbre, ni les chèques rejetés).
// Sorti : les dépenses, la pub et les abonnements payés notés dans la trésorerie avec ce projet.
// Les dollars sont comptés en DA au taux de « Mes informations ». Une facture ou une sortie sans projet va à l'agence.
import { da } from './format'
import type { DeviseCompte } from './tresorerie'

export type Projet = { id: string; nom: string; agence: boolean; created_at: string }
export type RentreeProjet = { id: string; projet_id: string; date: string; facture_id: string; facture_numero: string; client_nom: string; montant: number }
export type SortieProjet = { id: string; projet_id: string; date: string; titre: string; detail: string; compte_nom: string; montant: number; devise: DeviseCompte }

export type BilanProjet = {
  projet: Projet
  rentre: number
  // Ce qui est sorti, en DA (les dollars convertis si le taux est saisi).
  sorti: number
  dollars: number
  euros: number
  // Des dollars n'ont pas pu être convertis : le taux du dollar n'est pas saisi.
  sansTaux: boolean
  resultat: number
}

// En DA : un montant en dollars au taux de « Mes informations » ; les euros ne sont pas convertis (pas de taux).
export const sortieEnDa = (s: SortieProjet, taux: number | null) => (s.devise === 'DZD' ? s.montant : s.devise === 'USD' && taux ? Math.round(s.montant * taux) : null)

export const bilanProjet = (projet: Projet, rentrees: RentreeProjet[], sorties: SortieProjet[], taux: number | null): BilanProjet => {
  const siennes = sorties.filter((s) => s.projet_id === projet.id)
  const rentre = rentrees.filter((r) => r.projet_id === projet.id).reduce((t, r) => t + r.montant, 0)
  const sorti = siennes.reduce((t, s) => t + (sortieEnDa(s, taux) ?? 0), 0)
  const dollars = Math.round(siennes.filter((s) => s.devise === 'USD').reduce((t, s) => t + s.montant, 0) * 100) / 100
  const euros = Math.round(siennes.filter((s) => s.devise === 'EUR').reduce((t, s) => t + s.montant, 0) * 100) / 100
  return { projet, rentre, sorti, dollars, euros, sansTaux: dollars > 0 && !taux, resultat: rentre - sorti }
}

// Ce qu'un projet rapporte, avec son signe.
export const avecSigne = (n: number) => (n > 0 ? `+ ${da(n)}` : n < 0 ? `− ${da(-n)}` : da(0))
