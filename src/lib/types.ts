export type Client = {
  id: string
  type: 'pro' | 'particulier'
  nom: string
  nif: string
  contact: string
  adresse: string
  telephone: string
  email: string
}

export type Element = { id?: string; nom: string; prix_an: number; cout_an: number }

export type Service = {
  id: string
  nom: string
  description: string
  prix: number
  facturation: 'forfait' | 'mois'
  service_elements: Element[]
}

export type Activite = { nom: string; code: string }

export type Profil = {
  nom: string
  activite: string
  adresse: string
  telephone: string
  email: string
  nif: string
  carte_numero: string
  carte_valide: string | null
  activites: Activite[]
  banque: string
  rib: string
  ordre_cheque: string
  timbre_1: number
  timbre_2: number
  timbre_3: number
  prefixe_devis: string
  prochain_devis: number
  prefixe_facture: string
  prochain_facture: number
  mention_tva: string
  validite_jours: number
  acompte_pct: number
  delai_jours: number
  alerte_jours: number
}

// Résultat d'un enregistrement : un message d'erreur ou une confirmation,
// avec les valeurs saisies pour que le formulaire les garde affichées.
export type Etat = { erreur?: string; ok?: string; valeurs?: Record<string, string> }
