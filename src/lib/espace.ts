import type { Client } from './types'

// Les réglages de l'espace d'un client : son type, son budget Ads, ce qu'il crée et ce qu'il voit.

export const TYPES_CLIENT: [Client['type'], string][] = [
  ['particulier', 'Particulier'],
  ['pro', 'Entreprise'],
  ['agence', 'Agence partenaire'],
]

export const BUDGETS_ADS: [Client['budget_ads'], string][] = [
  ['avance', 'Payé d’avance'],
  ['bc', 'Bon de commande'],
  ['compte_client', 'Compte du client'],
]

export const GESTIONS: [NonNullable<Client['gestion']>, string][] = [
  ['fixe', 'Montant fixe'],
  ['pourcentage', 'Pourcentage du dépensé'],
]

export const PLANS_AGENCE: [NonNullable<Client['plan_agence']>, string][] = [
  ['rien', 'Rien'],
  ['campagnes', 'Les campagnes'],
  ['tout', 'Tout'],
]

export const VOIT_ADSETS: [Client['voit_adsets'], string][] = [
  ['caches', 'Cachés'],
  ['visibles', 'Visibles'],
  ['resultats', 'Avec résultats'],
]

// Libellé d'un choix dans une de ces listes.
export const libelle = <T extends string>(liste: [T, string][], valeur: T | null | undefined) =>
  liste.find(([code]) => code === valeur)?.[1] ?? ''

// Une entreprise ou une agence partenaire : une société, avec ses identifiants (NIF, NIS, registre du commerce).
export const estSociete = (client: Pick<Client, 'type'>) => client.type !== 'particulier'

// Pourcentage écrit à la française : « 10 % », « 12,5 % ».
export const pourcent = (n: number) => `${String(n).replace('.', ',')} %`
