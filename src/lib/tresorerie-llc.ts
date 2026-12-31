// La trésorerie de la LLC (partie 3, lot 3, maquette du 05/12/2026), à part de la sienne.
// Mêmes règles que sa trésorerie : l'argent de la LLC (ce que Rubis suit) et le solde de la banque (qu'il met à jour) ;
// la différence est l'écart (ce que Rubis n'a pas encore noté, des frais de banque par exemple).
// Stripe est un compte : le paiement y entre en entier, les frais Stripe en sortent, puis Stripe verse le reste sur la banque.
// Les calculs reprennent ceux de sa trésorerie (etatCompte), avec les comptes et mouvements de la LLC mis à leur forme.
import type { DeviseLlc } from './llc'
import { effetsDe, etatCompte, travailAu, type Compte, type EtatCompte, type LigneTresorerie, type Mouvement, type PaiementRecu, type SoldeBanque } from './tresorerie'

export type CompteLlc = {
  id: string
  nom: string
  banque: string
  devise: DeviseLlc
  genre: 'banque' | 'stripe' | 'especes'
  depart: number
  solde_depart: number
  depart_le: string
  created_at: string
}
export type GenreMouvementLlc = 'versement' | 'depense' | 'verse'
export type MouvementLlc = {
  id: string
  date: string
  genre: GenreMouvementLlc
  de: string
  vers: string | null
  vers_toi: string | null
  montant: number
  libelle: string
  projet_id: string | null
  created_at: string
}
// Le paiement d'une facture de la LLC : le montant entier, et les frais (Stripe) qui en sortent.
export type ReglementLlc = {
  id: string
  facture_id: string
  facture_numero: string
  client_nom: string
  compte_id: string
  mode: 'stripe' | 'virement' | 'especes' | 'cheque'
  date: string
  montant: number
  frais: number
  created_at: string
}

export const COLONNES_COMPTE_LLC = 'id,nom,banque,devise,genre,depart,solde_depart,depart_le,created_at'
export const COLONNES_MOUVEMENT_LLC = 'id,date,genre,de,vers,vers_toi,montant,libelle,projet_id,created_at'
export const typerCompteLlc = (c: CompteLlc): CompteLlc => ({ ...c, depart: Number(c.depart), solde_depart: Number(c.solde_depart) })
export const typerMouvementLlc = (m: MouvementLlc): MouvementLlc => ({ ...m, montant: Number(m.montant) })

// Mis à la forme de sa trésorerie : un versement passe d'un compte à l'autre ; une dépense, « La LLC te verse »
// et les frais Stripe sortent du compte ; un paiement y entre en entier.
const versCompte = (c: CompteLlc): Compte => ({ ...c, genre: 'banque', principal: false, numero: '' })
const versMouvements = (mouvements: MouvementLlc[], reglements: ReglementLlc[]): Mouvement[] => [
  ...mouvements.map(
    (m): Mouvement => ({
      id: m.id,
      date: m.date,
      genre: m.genre === 'versement' ? 'virement' : 'depense',
      de: m.de,
      vers: m.genre === 'versement' ? m.vers : null,
      montant: m.montant,
      recu: null,
      budget_id: null,
      frais_id: null,
      libelle: m.libelle,
      created_at: m.created_at,
    }),
  ),
  ...reglements
    .filter((r) => r.frais > 0)
    .map(
      (r): Mouvement => ({
        id: `frais-${r.id}`,
        date: r.date,
        genre: 'depense',
        de: r.compte_id,
        vers: null,
        montant: r.frais,
        recu: null,
        budget_id: null,
        frais_id: null,
        libelle: '',
        created_at: r.created_at,
      }),
    ),
]
const versPaiements = (reglements: ReglementLlc[]): PaiementRecu[] =>
  reglements.map((r) => ({
    id: r.id,
    facture_id: r.facture_id,
    facture_numero: r.facture_numero,
    client_nom: r.client_nom,
    mode: 'virement',
    date: r.date,
    montant: r.montant,
    timbre: 0,
    compte_id: r.compte_id,
    created_at: r.created_at,
  }))

// L'état d'un compte de la LLC : `travail` est l'argent de la LLC, `banque` le solde de la banque (ou chez Stripe),
// `aToi` l'écart entre les deux.
export const etatCompteLlc = (c: CompteLlc, mouvements: MouvementLlc[], reglements: ReglementLlc[], soldes: SoldeBanque[]): EtatCompte =>
  etatCompte(versCompte(c), versMouvements(mouvements, reglements), versPaiements(reglements), soldes)

// L'argent de la LLC sur un compte à une date : pour comparer avec un solde recopié ce jour-là.
export const argentAu = (c: CompteLlc, mouvements: MouvementLlc[], reglements: ReglementLlc[], date: string) =>
  travailAu(versCompte(c), effetsDe(versCompte(c), versMouvements(mouvements, reglements), versPaiements(reglements)), date)

// Les lignes de la liste des mouvements de la LLC, de la plus récente à la plus ancienne.
// `tesComptes` : les noms de ses comptes à lui, pour « La LLC te verse ».
export const lignesLlc = (comptes: CompteLlc[], mouvements: MouvementLlc[], reglements: ReglementLlc[], tesComptes: Map<string, string>): LigneTresorerie[] => {
  const parId = new Map(comptes.map((c) => [c.id, c]))
  const nom = (id: string | null) => (id ? (parId.get(id)?.nom ?? 'Compte') : '')
  const devise = (id: string | null) => (id ? (parId.get(id)?.devise ?? 'USD') : 'USD')
  const ligne = (l: Omit<LigneTresorerie, 'recu' | 'deviseRecue'>): LigneTresorerie => ({ ...l, recu: null, deviseRecue: null })
  const deMouvements = mouvements.map((m) => {
    const stripe = parId.get(m.de)?.genre === 'stripe'
    if (m.genre === 'versement')
      return ligne({
        id: m.id,
        date: m.date,
        cle: m.created_at,
        titre: stripe ? 'Versement de Stripe' : 'Entre les comptes de la LLC',
        detail: m.libelle,
        de: nom(m.de),
        vers: nom(m.vers),
        deId: m.de,
        versId: m.vers,
        montant: m.montant,
        devise: devise(m.de),
        sens: 'passage',
        genre: 'virement',
      })
    if (m.genre === 'verse')
      return ligne({
        id: m.id,
        date: m.date,
        cle: m.created_at,
        titre: 'La LLC te verse',
        detail: m.libelle,
        de: nom(m.de),
        vers: `${tesComptes.get(m.vers_toi ?? '') ?? 'Ton compte'} (toi)`,
        deId: m.de,
        versId: null,
        montant: m.montant,
        devise: devise(m.de),
        sens: 'sortie',
        genre: 'depense',
      })
    return ligne({
      id: m.id,
      date: m.date,
      cle: m.created_at,
      titre: 'Dépense',
      detail: m.libelle,
      de: nom(m.de),
      vers: '',
      deId: m.de,
      versId: null,
      montant: m.montant,
      devise: devise(m.de),
      sens: 'sortie',
      genre: 'depense',
    })
  })
  const dePaiements = reglements.flatMap((r) => {
    const recu = ligne({
      id: r.id,
      date: r.date,
      cle: r.created_at,
      titre: r.mode === 'stripe' ? 'Paiement par Stripe' : r.mode === 'cheque' ? 'Paiement par chèque' : r.mode === 'especes' ? 'Paiement en espèces' : 'Paiement par virement',
      detail: r.facture_numero,
      de: r.client_nom,
      vers: nom(r.compte_id),
      deId: null,
      versId: r.compte_id,
      montant: r.montant,
      devise: devise(r.compte_id),
      sens: 'entree',
      genre: 'paiement',
    })
    if (!(r.frais > 0)) return [recu]
    // Les frais juste au-dessus du paiement dans la liste (même date, un instant plus tard).
    return [
      recu,
      ligne({
        id: `frais-${r.id}`,
        date: r.date,
        cle: `${r.created_at}~`,
        titre: r.mode === 'stripe' ? 'Frais Stripe' : 'Frais',
        detail: r.facture_numero,
        de: nom(r.compte_id),
        vers: '',
        deId: r.compte_id,
        versId: null,
        montant: r.frais,
        devise: devise(r.compte_id),
        sens: 'sortie',
        genre: 'depense',
      }),
    ]
  })
  return [...deMouvements, ...dePaiements].sort((a, b) => b.date.localeCompare(a.date) || b.cle.localeCompare(a.cle))
}
