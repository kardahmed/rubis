// LLC (partie 3, maquette du 05/12/2026) : sa deuxième entreprise, gérée dans Rubis mais à part de l'auto-entreprise.
// Des clients hors d'Algérie, payés en dollars ou en euros, par Stripe ou par virement.
import { usd } from './format'
import { eur } from './tresorerie'

export type DeviseLlc = 'USD' | 'EUR'
export type PaiementLlc = 'stripe' | 'virement' | 'especes'

export type Llc = {
  nom: string
  pays: string
  adresse: string
  email: string
  telephone: string
  ein: string
  virement_usd: string
  virement_eur: string
  // Sa série de numéros : le début (« INV 2026- ») et le prochain numéro.
  prefixe: string
  prochain: number
  // Celle de ses devis (31/12/2026) : « QUO 2026- » et le prochain numéro.
  prefixe_devis: string
  prochain_devis: number
  // Et celle de ses bons de commande : « PO 2026- » et le prochain numéro.
  prefixe_bc: string
  prochain_bc: number
  // Et celle de ses avoirs : « CN 2026- » et le prochain numéro.
  prefixe_avoir: string
  prochain_avoir: number
}
export const LLC_VIDE: Llc = {
  nom: '',
  pays: '',
  adresse: '',
  email: '',
  telephone: '',
  ein: '',
  virement_usd: '',
  virement_eur: '',
  prefixe: `INV ${new Date().getFullYear()}-`,
  prochain: 1,
  prefixe_devis: `QUO ${new Date().getFullYear()}-`,
  prochain_devis: 1,
  prefixe_bc: `PO ${new Date().getFullYear()}-`,
  prochain_bc: 1,
  prefixe_avoir: `CN ${new Date().getFullYear()}-`,
  prochain_avoir: 1,
}
export const numeroSuivant = (llc: Llc) => `${llc.prefixe}${String(llc.prochain).padStart(3, '0')}`
export const numeroDevisSuivant = (llc: Llc) => `${llc.prefixe_devis}${String(llc.prochain_devis).padStart(3, '0')}`
export const numeroBcSuivant = (llc: Llc) => `${llc.prefixe_bc}${String(llc.prochain_bc).padStart(3, '0')}`

export type ClientLlc = {
  id: string
  nom: string
  pays: string
  adresse: string
  email: string
  numero_fiscal: string
  devise: DeviseLlc
  // Non renseigné tant qu'Ahmad ne l'a pas réglé dans la fiche.
  paiement: PaiementLlc | null
  // Sa marge et ses frais de transaction, en % (30/12/2026) : ce qui lui est facturé sur la dépense pub.
  marge_pct: number
  frais_pct: number
  created_at: string
  // Transféré dans l'auto-entreprise (31/12/2026) : sa fiche là-bas. La fiche d'ici reste, cachée de la liste.
  en_ae?: string | null
}

// Ce qui est facturé au client sur une dépense pub : dépense × (1 + marge) × (1 + frais de transaction). Vu par Ahmad seul.
export const aFacturerLlc = (depense: number, c: Pick<ClientLlc, 'marge_pct' | 'frais_pct'>) =>
  Math.round(depense * (1 + Number(c.marge_pct || 0) / 100) * (1 + Number(c.frais_pct || 0) / 100) * 100) / 100

export const DEVISES_LLC: [DeviseLlc, string][] = [
  ['USD', 'Dollars ($)'],
  ['EUR', 'Euros (€)'],
]
export const PAIEMENTS_LLC: [PaiementLlc, string][] = [
  ['stripe', 'Stripe'],
  ['virement', 'Virement'],
  ['especes', 'Espèces'],
]
export const estDeviseLlc = (v: string): v is DeviseLlc => DEVISES_LLC.some(([d]) => d === v)
export const estPaiementLlc = (v: string): v is PaiementLlc => PAIEMENTS_LLC.some(([p]) => p === v)
export const nomDevise = (d: DeviseLlc) => (d === 'EUR' ? 'Euros' : 'Dollars')
export const nomPaiement = (p: PaiementLlc | null) => (p === 'virement' ? 'Virement' : p === 'especes' ? 'Espèces' : p === 'stripe' ? 'Stripe' : '')

// Ce qui ne change pas : l'argent de la LLC reste à part de l'auto-entreprise.
export const HORS_CA = 'Ce que la LLC encaisse ne compte pas dans ton chiffre d’affaires d’auto-entrepreneur, ni dans son plafond, ni dans « Fiscalité ».'

// Pays proposés pendant la saisie ; on peut en écrire un autre.
export const PAYS = ['États-Unis', 'Canada', 'Royaume-Uni', 'France', 'Belgique', 'Suisse', 'Allemagne', 'Espagne', 'Italie', 'Pays-Bas', 'Émirats arabes unis', 'Arabie saoudite', 'Qatar', 'Maroc', 'Tunisie']

// ---------- Factures de la LLC (lot 2) ----------

export type LigneLlc = { designation: string; detail: string; quantite: number; prix: number }
export type FactureLlc = {
  id: string
  client_id: string
  statut: 'brouillon' | 'validee'
  numero: string | null
  date: string
  echeance: string
  devise: DeviseLlc
  paiement: PaiementLlc
  lien_stripe: string
  objet: string
  // Remise sur le total : en % ou en montant dans la devise de la facture.
  remise_type: RemiseLlc
  remise_valeur: number
  projet_id: string | null
  created_at: string
  lignes: LigneLlc[]
  // Le client, pour les listes et la facture.
  client_nom: string
  client_pays: string
  // Ses paiements (lot 3) et ce qui est déjà payé.
  paiements: PaiementFactureLlc[]
  paye: number
  // Ses avoirs (31/12/2026) et leur total ; d'où elle vient et où elle est allée, en cas de transfert entre les entités.
  avoirs?: AvoirLlc[]
  avoir?: number
  vers_ae?: string | null
  de_ae?: string | null
}
export type AvoirLlc = { id: string; numero: string; date: string; montant: number; motif: string }
// Le moyen d'un encaissement (30/12/2026) : celui de la facture, ou un chèque, avec son numéro, sa banque et sa photo.
export type ModeEncaissementLlc = PaiementLlc | 'cheque'
export type PaiementFactureLlc = {
  id: string
  date: string
  montant: number
  frais: number
  mode: ModeEncaissementLlc
  compte_id: string
  created_at: string
  cheque_numero?: string
  cheque_banque?: string
  justificatif?: string
}
export const nomEncaissementLlc = (p: Pick<PaiementFactureLlc, 'mode' | 'cheque_numero'>) =>
  p.mode === 'cheque' ? `Chèque${p.cheque_numero ? ` n° ${p.cheque_numero}` : ''}` : nomPaiement(p.mode)

const centimes = (n: number) => Math.round(n * 100)
export const totalLigne = (l: { quantite: number; prix: number }) => centimes(l.quantite * l.prix) / 100
export const totalFacture = (lignes: { quantite: number; prix: number }[]) => lignes.reduce((t, l) => t + centimes(totalLigne(l)), 0) / 100

// ---------- Remise sur le total ----------
export type RemiseLlc = 'pct' | 'montant' | null
// « 10 % » ou « 150 » (dans la devise de la facture) ; vide : pas de remise.
export const lireRemiseLlc = (saisie: string): { type: RemiseLlc; valeur: number } => {
  const t = saisie.trim()
  if (!t) return { type: null, valeur: 0 }
  const n = parseFloat(t.replace(/[^\d,.]/g, '').replace(',', '.'))
  if (!Number.isFinite(n) || n <= 0) return { type: null, valeur: 0 }
  return t.includes('%') ? { type: 'pct', valeur: Math.min(n, 100) } : { type: 'montant', valeur: Math.round(n * 100) / 100 }
}
export const ecrireRemiseLlc = (type: RemiseLlc, valeur: number) => (type === 'pct' ? `${String(valeur).replace('.', ',')} %` : type === 'montant' ? String(valeur).replace('.', ',') : '')
export const montantRemiseLlc = (sousTotal: number, type: RemiseLlc, valeur: number) =>
  type === 'pct' ? centimes((sousTotal * Math.min(100, valeur)) / 100) / 100 : type === 'montant' ? Math.min(valeur, sousTotal) : 0
// Ce que le client doit : les lignes, moins la remise sur le total.
export const totalAPayer = (f: { lignes: { quantite: number; prix: number }[]; remise_type?: RemiseLlc; remise_valeur?: number }) => {
  const sous = totalFacture(f.lignes)
  return centimes(sous - montantRemiseLlc(sous, f.remise_type ?? null, Number(f.remise_valeur ?? 0))) / 100
}

// Montant dans la devise de la facture, en français : « 1 500,00 $ » ou « 1 200,00 € ».
export const montantLlc = (n: number, devise: DeviseLlc) => (devise === 'EUR' ? eur(n) : usd(n))
// Sur la facture en anglais : « $1,500.00 » ou « €1,200.00 ».
export const montantAnglais = (n: number, devise: DeviseLlc) =>
  `${devise === 'EUR' ? '€' : '$'}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// L'état d'une facture de la LLC, comme pour l'auto-entreprise : brouillon, non payée, en retard, partielle, payée.
// `paye` : ce qui a déjà été reçu.
// Un avoir (31/12/2026) réduit ce qui reste à payer ; s'il couvre toute la facture, elle est annulée par avoir.
export const etatFactureLlc = (f: FactureLlc, jour: string, paye = f.paye): { etat: 'brouillon' | 'nonpayee' | 'retard' | 'partielle' | 'payee' | 'annulee'; retard: number; reste: number } => {
  const total = totalAPayer(f)
  const avoir = Number(f.avoir ?? 0)
  const reste = Math.max(0, Math.round((total - paye - avoir) * 100) / 100)
  if (f.statut === 'brouillon') return { etat: 'brouillon', retard: 0, reste: total }
  if (avoir > 0 && avoir >= total - 0.004) return { etat: 'annulee', retard: 0, reste: 0 }
  if (reste <= 0) return { etat: 'payee', retard: 0, reste: 0 }
  const retard = Math.round((Date.parse(jour) - Date.parse(f.echeance)) / 86_400_000)
  if (retard > 0) return { etat: 'retard', retard, reste }
  return { etat: paye > 0 ? 'partielle' : 'nonpayee', retard: 0, reste }
}

// Sur la facture en anglais : le pays et la date en anglais.
const PAYS_EN: Record<string, string> = {
  'États-Unis': 'United States',
  'Canada': 'Canada',
  'Royaume-Uni': 'United Kingdom',
  'France': 'France',
  'Belgique': 'Belgium',
  'Suisse': 'Switzerland',
  'Allemagne': 'Germany',
  'Espagne': 'Spain',
  'Italie': 'Italy',
  'Pays-Bas': 'Netherlands',
  'Émirats arabes unis': 'United Arab Emirates',
  'Arabie saoudite': 'Saudi Arabia',
  'Qatar': 'Qatar',
  'Maroc': 'Morocco',
  'Tunisie': 'Tunisia',
  'Algérie': 'Algeria',
}
export const paysEnAnglais = (p: string) => PAYS_EN[p.trim()] ?? p.trim()
const MOIS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const dateAnglais = (iso: string) => `${MOIS_EN[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}, ${iso.slice(0, 4)}`

// ---------- Devis de la LLC (31/12/2026) : comme ses factures, en anglais, avec leur propre série ----------

export type StatutDevisLlc = 'brouillon' | 'envoye' | 'accepte' | 'refuse'
export type DevisLlc = {
  id: string
  client_id: string
  statut: StatutDevisLlc
  numero: string | null
  date: string
  // Valable jusqu'au.
  validite: string
  devise: DeviseLlc
  objet: string
  remise_type: RemiseLlc
  remise_valeur: number
  // La facture tirée du devis accepté.
  facture_id: string | null
  created_at: string
  lignes: LigneLlc[]
  client_nom: string
  client_pays: string
}
export const totalDevisLlc = (d: Pick<DevisLlc, 'lignes' | 'remise_type' | 'remise_valeur'>) => {
  const sousTotal = totalFacture(d.lignes)
  return Math.round((sousTotal - montantRemiseLlc(sousTotal, d.remise_type, d.remise_valeur)) * 100) / 100
}

// ---------- Abonnements de la LLC (31/12/2026) : les éléments d'un client qui se renouvellent à la même date ----------

export type ElementAbonnementLlc = { nom: string; prix_an: number; cout_an: number }
export type AbonnementLlc = {
  id: string
  client_id: string
  client_nom: string
  devise: DeviseLlc
  echeance: string
  elements: ElementAbonnementLlc[]
  // Totaux par an, dans la devise de l'abonnement.
  prix: number
  cout: number
}

// ---------- Bons de commande et budgets Ads de la LLC (31/12/2026) ----------

export type BudgetLlc = {
  id: string
  client_id: string
  genre: 'bc' | 'avance'
  // Bon de commande : son numéro ; payé d'avance : celui de sa facture.
  numero: string | null
  facture_id: string | null
  facture_numero: string | null
  date: string
  devise: DeviseLlc
  // Budget vendu au client, dans sa devise ; la commission s'ajoute par-dessus.
  budget: number
  commission_pct: number
  part_pct: number
  // Dollars pour une unité de la devise du budget (1 en dollars).
  taux: number
  transaction_pct: number
  etat: 'ouvert' | 'termine'
}
const deuxDecimales = (n: number) => Math.round(n * 100) / 100
export const nomBudgetLlc = (b: Pick<BudgetLlc, 'genre' | 'numero' | 'facture_numero'>) => (b.genre === 'bc' ? (b.numero ?? '') : `Payé d’avance, ${b.facture_numero ?? 'facture'}`)
export const commissionBudgetLlc = (b: Pick<BudgetLlc, 'budget' | 'commission_pct'>) => deuxDecimales((b.budget * b.commission_pct) / 100)
// Le vrai budget pub, en dollars : la part dépensée en pub, au prix du dollar, frais de transaction compris.
export const dollarsBudgetLlc = (b: Pick<BudgetLlc, 'budget' | 'part_pct' | 'taux' | 'transaction_pct'>) => deuxDecimales((b.budget * b.taux * b.part_pct) / 100 / (1 + b.transaction_pct / 100))
