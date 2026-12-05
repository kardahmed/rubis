// LLC (partie 3, maquette du 05/12/2026) : sa deuxième entreprise, gérée dans Rubis mais à part de l'auto-entreprise.
// Des clients hors d'Algérie, payés en dollars ou en euros, par Stripe ou par virement.
export type DeviseLlc = 'USD' | 'EUR'
export type PaiementLlc = 'stripe' | 'virement'

export type Llc = { nom: string; pays: string; adresse: string; email: string; telephone: string; ein: string; virement_usd: string; virement_eur: string }
export const LLC_VIDE: Llc = { nom: '', pays: '', adresse: '', email: '', telephone: '', ein: '', virement_usd: '', virement_eur: '' }

export type ClientLlc = {
  id: string
  nom: string
  pays: string
  adresse: string
  email: string
  numero_fiscal: string
  devise: DeviseLlc
  paiement: PaiementLlc
  created_at: string
}

export const DEVISES_LLC: [DeviseLlc, string][] = [
  ['USD', 'Dollars ($)'],
  ['EUR', 'Euros (€)'],
]
export const PAIEMENTS_LLC: [PaiementLlc, string][] = [
  ['stripe', 'Stripe'],
  ['virement', 'Virement'],
]
export const estDeviseLlc = (v: string): v is DeviseLlc => DEVISES_LLC.some(([d]) => d === v)
export const estPaiementLlc = (v: string): v is PaiementLlc => PAIEMENTS_LLC.some(([p]) => p === v)
export const nomDevise = (d: DeviseLlc) => (d === 'EUR' ? 'Euros' : 'Dollars')
export const nomPaiement = (p: PaiementLlc) => (p === 'virement' ? 'Virement' : 'Stripe')

// Pays proposés pendant la saisie ; on peut en écrire un autre.
export const PAYS = ['États-Unis', 'Canada', 'Royaume-Uni', 'France', 'Belgique', 'Suisse', 'Allemagne', 'Espagne', 'Italie', 'Pays-Bas', 'Émirats arabes unis', 'Arabie saoudite', 'Qatar', 'Maroc', 'Tunisie']
