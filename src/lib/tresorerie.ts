// Trésorerie (décisions du 05/12/2026) : ses comptes, l'argent qui passe de l'un à l'autre, et ses deux chiffres par compte.
// L'argent du travail : ce que Rubis suit (paiements reçus, versements, retraits, achats de devises, sorties).
// Le solde de la banque : le dernier qu'il a recopié, plus les mouvements datés après (sauf « Pour toi », qui ne touche pas la banque).
// La différence entre les deux, c'est son argent à lui. Rien de tout cela ne change l'encaissé.
import { ajouterAns } from './calculs'
import { da, nombre, usd } from './format'

export type DeviseCompte = 'DZD' | 'USD' | 'EUR'
export type Compte = {
  id: string
  nom: string
  banque: string
  devise: DeviseCompte
  genre: 'banque' | 'especes'
  principal: boolean
  depart: number
  solde_depart: number
  depart_le: string
  // Numéro du compte à la banque, lu sur ses relevés (09/12/2026).
  numero: string
  created_at: string
}
export type GenreMouvement = 'versement' | 'retrait' | 'virement' | 'achat' | 'depense' | 'pub' | 'pour_moi' | 'frais'
export type Mouvement = {
  id: string
  date: string
  genre: GenreMouvement
  de: string
  vers: string | null
  montant: number
  recu: number | null
  budget_id: string | null
  frais_id: string | null
  libelle: string
  created_at: string
  // Pour les filtres (15/12/2026) : catégorie, facture ou devis lié.
  categorie?: string | null
  facture_id?: string | null
  devis_id?: string | null
}
export type SoldeBanque = { id: string; compte_id: string; date: string; montant: number; created_at: string }
// Un paiement de facture arrivé sur un compte. Pour un chèque, il compte le jour de son encaissement.
// « llc » : de l'argent que la LLC lui a versé (« La LLC te verse », partie 3) ; ce n'est pas un paiement de facture.
export type PaiementRecu = {
  id: string
  facture_id: string
  facture_numero: string
  client_nom: string
  mode: 'virement' | 'cheque' | 'especes' | 'llc'
  date: string
  montant: number
  timbre: number
  compte_id: string
  created_at: string
}

export const COLONNES_COMPTE = 'id,nom,banque,devise,genre,principal,depart,solde_depart,depart_le,numero,created_at'
export const COLONNES_MOUVEMENT = 'id,date,genre,de,vers,montant,recu,budget_id,frais_id,libelle,created_at,categorie,facture_id,devis_id'

export const typerCompte = (c: Compte): Compte => ({ ...c, depart: Number(c.depart), solde_depart: Number(c.solde_depart) })
export const typerMouvement = (m: Mouvement): Mouvement => ({ ...m, montant: Number(m.montant), recu: m.recu === null ? null : Number(m.recu) })

// Montants : DA sans centimes, dollars et euros à deux décimales.
export const eur = (n: number) => usd(n).replace(/\$$/, '€')
export const enDeviseCompte = (n: number, devise: DeviseCompte) => (devise === 'USD' ? usd(n) : devise === 'EUR' ? eur(n) : da(n))
export const NOMS_DEVISE: Record<DeviseCompte, string> = { DZD: 'en DA', USD: 'en dollars', EUR: 'en euros' }
export const UNITE: Record<DeviseCompte, string> = { DZD: 'DA', USD: '$', EUR: '€' }
// Valeur de départ d'un champ de montant : DA sans centimes, devises avec leurs centimes s'il y en a.
export const pourChamp = (n: number, devise: DeviseCompte) => (devise === 'DZD' || Number.isInteger(n) ? nombre(n) : n.toFixed(2).replace('.', ','))

// Un taux d'achat : entier s'il tombe juste (285), sinon au centime (285,71).
export const tauxLisible = (n: number) => {
  const r = Math.round(n * 100) / 100
  return Number.isInteger(r) ? nombre(r) : r.toFixed(2).replace('.', ',')
}

// Ce qu'un mouvement ou un paiement fait à un compte : le montant (+ entre, − sort), et s'il touche le solde de la banque.
export type Effet = { compte: string; date: string; montant: number; banque: boolean }

const effetsMouvement = (m: Mouvement): Effet[] => {
  const sortie: Effet = { compte: m.de, date: m.date, montant: -m.montant, banque: m.genre !== 'pour_moi' }
  if (!m.vers) return [sortie]
  return [sortie, { compte: m.vers, date: m.date, montant: m.genre === 'achat' ? (m.recu ?? 0) : m.montant, banque: true }]
}
// Un paiement en espèces entre avec son droit de timbre : c'est le liquide reçu.
const effetPaiement = (p: PaiementRecu): Effet => ({ compte: p.compte_id, date: p.date, montant: p.montant + p.timbre, banque: true })

export const effetsDe = (compte: Compte, mouvements: Mouvement[], paiements: PaiementRecu[]) =>
  [...mouvements.flatMap(effetsMouvement), ...paiements.map(effetPaiement)].filter((e) => e.compte === compte.id && e.date >= compte.depart_le)

export type EtatCompte = {
  compte: Compte
  // L'argent du travail aujourd'hui.
  travail: number
  // Le solde de la banque estimé : le dernier recopié, plus les mouvements datés après.
  banque: number
  // Ton argent à toi : la différence.
  aToi: number
  // Le dernier solde recopié : sa date, s'il y a eu des mouvements depuis, et si c'est encore celui du départ.
  releve: string
  depuis: boolean
  auDepart: boolean
}

const somme = (effets: Effet[]) => Math.round(effets.reduce((s, e) => s + e.montant, 0) * 100) / 100

// L'argent du travail d'un compte à une date (mouvements datés jusqu'à ce jour compris).
export const travailAu = (compte: Compte, effets: Effet[], date: string) => compte.depart + somme(effets.filter((e) => e.date <= date))

export const etatCompte = (compte: Compte, mouvements: Mouvement[], paiements: PaiementRecu[], soldes: SoldeBanque[]): EtatCompte => {
  const effets = effetsDe(compte, mouvements, paiements)
  const travail = compte.depart + somme(effets)
  const dernier = soldes
    .filter((s) => s.compte_id === compte.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))[0]
  // Le dernier solde recopié, sinon celui du départ (qui ne compte aucun mouvement).
  const reference = dernier ? { date: dernier.date, montant: Number(dernier.montant), travail: travailAu(compte, effets, dernier.date) } : { date: compte.depart_le, montant: compte.solde_depart, travail: compte.depart }
  const apres = effets.filter((e) => (dernier ? e.date > reference.date : true))
  const banque = Math.round((reference.montant + somme(apres.filter((e) => e.banque))) * 100) / 100
  return {
    compte,
    travail: Math.round(travail * 100) / 100,
    banque,
    aToi: Math.round((banque - travail) * 100) / 100,
    releve: reference.date,
    depuis: apres.some((e) => e.banque),
    auDepart: !dernier,
  }
}

// Une ligne de la liste des mouvements : un mouvement noté ou un paiement de facture.
export type LigneTresorerie = {
  id: string
  date: string
  cle: string
  titre: string
  detail: string
  de: string
  vers: string
  // Le compte d'où l'argent sort (ou null), celui où il arrive (ou null).
  deId: string | null
  versId: string | null
  montant: number
  recu: number | null
  devise: DeviseCompte
  deviseRecue: DeviseCompte | null
  sens: 'entree' | 'sortie' | 'passage'
  genre: GenreMouvement | 'paiement'
}

export const TITRES: Record<GenreMouvement, string> = {
  versement: 'Versement',
  retrait: 'Retrait',
  virement: 'Entre mes comptes',
  achat: 'Achat de devises',
  depense: 'Dépense',
  pub: 'Pub payée',
  pour_moi: 'Pour toi',
  frais: 'Abonnement payé',
}
const TITRE_PAIEMENT = { virement: 'Paiement par virement', cheque: 'Paiement par chèque', especes: 'Paiement en espèces', llc: 'Reçu de la LLC' } as const

export const lignesTresorerie = (
  comptes: Compte[],
  mouvements: Mouvement[],
  paiements: PaiementRecu[],
  nomsBC: Map<string, string>,
): LigneTresorerie[] => {
  const parId = new Map(comptes.map((c) => [c.id, c]))
  const nom = (id: string | null) => (id ? (parId.get(id)?.nom ?? 'Compte') : '')
  const devise = (id: string | null): DeviseCompte => (id ? (parId.get(id)?.devise ?? 'DZD') : 'DZD')
  const deMouvements = mouvements.map((m): LigneTresorerie => {
    const bc = m.budget_id ? nomsBC.get(m.budget_id) : ''
    const taux = m.genre === 'achat' && m.recu ? `${tauxLisible(m.montant / m.recu)} DA pour 1 ${UNITE[devise(m.vers)]}` : ''
    return {
      id: m.id,
      date: m.date,
      cle: m.created_at,
      titre: TITRES[m.genre],
      detail: [bc, m.genre === 'pour_moi' ? 'L’argent reste sur le compte et devient le tien' : m.libelle, taux].filter(Boolean).join(', '),
      de: nom(m.de),
      vers: m.genre === 'pour_moi' ? 'Ton argent à toi' : nom(m.vers),
      deId: m.de,
      versId: m.vers,
      montant: m.montant,
      recu: m.recu,
      devise: devise(m.de),
      deviseRecue: m.vers ? devise(m.vers) : null,
      sens: m.vers || m.genre === 'pour_moi' ? 'passage' : 'sortie',
      genre: m.genre,
    }
  })
  const dePaiements = paiements.map(
    (p): LigneTresorerie => ({
      id: p.id,
      date: p.date,
      cle: p.created_at,
      titre: TITRE_PAIEMENT[p.mode],
      detail: [p.facture_numero, p.timbre ? `dont ${da(p.timbre)} de timbre` : ''].filter(Boolean).join(', '),
      de: p.client_nom,
      vers: nom(p.compte_id),
      deId: null,
      versId: p.compte_id,
      montant: p.montant + p.timbre,
      recu: null,
      devise: devise(p.compte_id),
      deviseRecue: null,
      sens: 'entree',
      genre: 'paiement',
    }),
  )
  return [...deMouvements, ...dePaiements].sort((a, b) => b.date.localeCompare(a.date) || b.cle.localeCompare(a.cle))
}

// Ce qu'une ligne fait à un compte : ce qui entre et ce qui sort.
export const surCompte = (l: LigneTresorerie, compteId: string) => {
  const entre = l.versId === compteId ? (l.genre === 'achat' ? (l.recu ?? 0) : l.montant) : 0
  const sort = l.deId === compteId ? l.montant : 0
  return { entre, sort }
}

// Les lignes d'un compte, de la plus récente à la plus ancienne, avec l'argent du travail après chacune.
export const lignesDuCompte = (compte: Compte, lignes: LigneTresorerie[], travail: number) => {
  const resultat: { l: LigneTresorerie; entre: number; sort: number; apres: number }[] = []
  let apres = travail
  for (const l of lignes) {
    if ((l.deId !== compte.id && l.versId !== compte.id) || l.date < compte.depart_le) continue
    const { entre, sort } = surCompte(l, compte.id)
    resultat.push({ l, entre, sort, apres })
    apres = Math.round((apres - entre + sort) * 100) / 100
  }
  return resultat
}

// « Mes frais », bouton « Payé » : l'échéance payée est la plus proche de la date du paiement (payé un peu avant ou un peu après),
// et le prochain paiement passe à l'échéance d'après.
const plusPeriode = (d: string, rythme: 'mensuel' | 'annuel', n: number) => {
  if (rythme === 'annuel') return ajouterAns(d, n)
  const x = new Date(`${d}T00:00:00Z`)
  x.setUTCMonth(x.getUTCMonth() + n)
  return x.toISOString().slice(0, 10)
}
const ecart = (a: string, b: string) => Math.abs(new Date(`${a}T00:00:00Z`).getTime() - new Date(`${b}T00:00:00Z`).getTime())
export const prochainApresPaiement = (echeance: string | null, rythme: 'mensuel' | 'annuel', paye: string) => {
  if (!echeance) return null
  // L'échéance d'avant (au plus tard le jour du paiement) et celle d'après.
  let avant = echeance
  for (let i = 0; avant > paye && i < 600; i++) avant = plusPeriode(avant, rythme, -1)
  for (let i = 0; plusPeriode(avant, rythme, 1) <= paye && i < 600; i++) avant = plusPeriode(avant, rythme, 1)
  const apres = plusPeriode(avant, rythme, 1)
  const payee = ecart(avant, paye) <= ecart(apres, paye) ? avant : apres
  return plusPeriode(payee, rythme, 1)
}
