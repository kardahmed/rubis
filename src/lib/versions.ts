// Versions d'un devis (négociation, maquette validée le 06/12/2026) : ce qui est parti chez le client à chaque envoi,
// ce qui a changé depuis, et l'historique. Sans accès à la base : l'éditeur s'en sert dans le navigateur, les actions sur le serveur.
// La comparaison suit celle de la base (fonction devis_a_jour) : tout ce qui est enregistré compte, l'ordre des lignes aussi.
import { dateFr, ecrireQuantite } from './calculs'
import { da } from './format'
import { lirePlan, type PlanDevis } from './plan'
import type { Devis } from './types'

export type LigneVersion = {
  designation: string
  description: string
  quantite: number
  unite: string
  prix_unitaire: number
  remise_type: 'pct' | 'da' | null
  remise_valeur: number
  brut: number
  remise: number
  net: number
}

// Le contenu d'un devis tel qu'il part chez le client (fonction contenu_devis de la base). Jamais de coût.
export type ContenuDevis = {
  date: string
  valable_jusqu: string | null
  acompte_pct: number
  premiere_echeance: string | null
  mention_tva: string
  total: number
  total_annuel: number
  // Remise sur le total : réglage, sous-total des lignes et montant (total = sous_total - remise_globale).
  remise_type: 'pct' | 'da' | null
  remise_valeur: number
  sous_total: number
  remise_globale: number
  client_id: string
  client_nom: string
  lignes: LigneVersion[]
  annuels: { nom: string; prix_an: number }[]
  plan: PlanDevis | null
}

// Un changement entre deux versions : « Tournage, prix », 320 000 DA, 290 000 DA. Sans valeurs : « Plan modifié ».
export type Changement = { quoi: string; avant?: string; apres?: string }

export type VersionDevis = { numero: number; envoyee_le: string; total: number }

export type TypeEntree = 'cree' | 'envoye' | 'negociation' | 'accepte' | 'refuse'

export type EntreeHistorique = {
  id: string
  quand: string
  type: TypeEntree
  version: number | null
  total: number | null
  changements: Changement[]
  demande: string | null
  montant: number | null
  // Entrée d'avant cet historique, ou demande notée pour un autre jour : le jour seul, sans l'heure.
  sansHeure: boolean
  jour: string | null
}

export type SuiviDevis = { versions: VersionDevis[]; derniere: ContenuDevis | null; historique: EntreeHistorique[] }

const objet = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const nombre = (v: unknown, defaut = 0) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) ? n : defaut
}
const chaine = (v: unknown) => (typeof v === 'string' ? v : '')
const jourOuNul = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)

// Le contenu enregistré d'une version, relu champ par champ.
export function lireContenu(v: unknown): ContenuDevis | null {
  if (!objet(v)) return null
  const lignes = Array.isArray(v.lignes) ? v.lignes.filter(objet) : []
  const annuels = Array.isArray(v.annuels) ? v.annuels.filter(objet) : []
  return {
    date: jourOuNul(v.date) ?? '',
    valable_jusqu: jourOuNul(v.valable_jusqu),
    acompte_pct: nombre(v.acompte_pct),
    premiere_echeance: jourOuNul(v.premiere_echeance),
    mention_tva: chaine(v.mention_tva),
    total: nombre(v.total),
    total_annuel: nombre(v.total_annuel),
    remise_type: v.remise_type === 'pct' || v.remise_type === 'da' ? v.remise_type : null,
    remise_valeur: nombre(v.remise_valeur),
    sous_total: nombre(v.sous_total, nombre(v.total)),
    remise_globale: nombre(v.remise_globale),
    client_id: chaine(v.client_id),
    client_nom: chaine(v.client_nom),
    lignes: lignes.map((l) => ({
      designation: chaine(l.designation),
      description: chaine(l.description),
      quantite: nombre(l.quantite, 1),
      unite: chaine(l.unite),
      prix_unitaire: nombre(l.prix_unitaire),
      remise_type: l.remise_type === 'pct' || l.remise_type === 'da' ? l.remise_type : null,
      remise_valeur: nombre(l.remise_valeur),
      brut: nombre(l.brut),
      remise: nombre(l.remise),
      net: nombre(l.net),
    })),
    annuels: annuels.map((a) => ({ nom: chaine(a.nom), prix_an: nombre(a.prix_an) })),
    plan: lirePlan(v.plan),
  }
}

// Une entrée de l'historique, relue depuis la base.
export function lireEntree(r: { id: string; quand: string; type: string; version: number | null; details: unknown }): EntreeHistorique | null {
  if (!['cree', 'envoye', 'negociation', 'accepte', 'refuse'].includes(r.type)) return null
  const d = objet(r.details) ? r.details : {}
  const changements = (Array.isArray(d.changements) ? d.changements.filter(objet) : [])
    .map((c) => ({ quoi: chaine(c.quoi), avant: typeof c.avant === 'string' ? c.avant : undefined, apres: typeof c.apres === 'string' ? c.apres : undefined }))
    .filter((c) => c.quoi)
  return {
    id: r.id,
    quand: r.quand,
    type: r.type as TypeEntree,
    version: r.version,
    total: d.total === undefined || d.total === null ? null : nombre(d.total),
    changements,
    demande: typeof d.demande === 'string' && d.demande ? d.demande : null,
    montant: d.montant === undefined || d.montant === null ? null : nombre(d.montant),
    sansHeure: d.heure === false,
    jour: jourOuNul(d.jour),
  }
}

// Les lignes se retrouvent par leur désignation ; deux lignes du même nom se suivent dans l'ordre.
// Chaque paire : [rang dans l'ancienne version, rang dans la nouvelle] ; null quand la ligne est ajoutée ou retirée.
function apparier(avant: string[], apres: string[]): [number | null, number | null][] {
  const pris = new Set<number>()
  const paires: [number | null, number | null][] = apres.map((nom, j) => {
    const i = avant.findIndex((a, k) => !pris.has(k) && a === nom)
    if (i < 0) return [null, j]
    pris.add(i)
    return [i, j]
  })
  avant.forEach((_, i) => {
    if (!pris.has(i)) paires.push([i, null])
  })
  return paires
}

// Les mêmes éléments, mais pas dans le même ordre.
const ordreChange = (paires: [number | null, number | null][]) => {
  const rangs = paires.filter(([i, j]) => i !== null && j !== null).map(([i]) => i as number)
  return rangs.some((r, k) => k > 0 && r < rangs[k - 1])
}

const NB = ' '
const pourcent = (n: number) => `${String(n).replace('.', ',')}${NB}%`
const remiseTexte = (l: Pick<LigneVersion, 'remise_type' | 'remise_valeur'>) =>
  l.remise_type === 'pct' ? pourcent(l.remise_valeur) : l.remise_type === 'da' ? da(l.remise_valeur) : 'aucune'
const memeRemise = (a: LigneVersion, b: LigneVersion) => a.remise_type === b.remise_type && a.remise_valeur === b.remise_valeur
const ligneChangee = (a: LigneVersion, b: LigneVersion) =>
  a.quantite !== b.quantite || a.unite !== b.unite || a.prix_unitaire !== b.prix_unitaire || !memeRemise(a, b) || a.description !== b.description

// Ce qui a changé entre deux versions, dans l'ordre de lecture du devis ; le total en dernier.
export function comparerContenus(avant: ContenuDevis, apres: ContenuDevis): Changement[] {
  const c: Changement[] = []
  if (avant.client_id !== apres.client_id) c.push({ quoi: 'Client', avant: avant.client_nom, apres: apres.client_nom })
  if (avant.date !== apres.date) c.push({ quoi: 'Date du devis', avant: dateFr(avant.date), apres: dateFr(apres.date) })
  if (avant.valable_jusqu !== apres.valable_jusqu)
    c.push({ quoi: 'Valable jusqu’au', avant: dateFr(avant.valable_jusqu) || 'sans date', apres: dateFr(apres.valable_jusqu) || 'sans date' })

  const lignes = apparier(avant.lignes.map((l) => l.designation), apres.lignes.map((l) => l.designation))
  for (const [i, j] of lignes) {
    const a = i === null ? null : avant.lignes[i]
    const b = j === null ? null : apres.lignes[j]
    if (!a && b) c.push({ quoi: `${b.designation}, ajouté`, apres: da(b.net) })
    else if (a && !b) c.push({ quoi: `${a.designation}, retiré`, avant: da(a.net) })
    else if (a && b) {
      if (a.quantite !== b.quantite || a.unite !== b.unite) c.push({ quoi: `${b.designation}, quantité`, avant: ecrireQuantite(a.quantite, a.unite), apres: ecrireQuantite(b.quantite, b.unite) })
      if (a.prix_unitaire !== b.prix_unitaire) c.push({ quoi: `${b.designation}, prix`, avant: da(a.prix_unitaire), apres: da(b.prix_unitaire) })
      if (!memeRemise(a, b)) c.push({ quoi: `${b.designation}, remise`, avant: remiseTexte(a), apres: remiseTexte(b) })
      if (a.description !== b.description) c.push({ quoi: `${b.designation}, description modifiée` })
    }
  }
  if (ordreChange(lignes)) c.push({ quoi: 'Ordre des services modifié' })

  const annuels = apparier(avant.annuels.map((a) => a.nom), apres.annuels.map((a) => a.nom))
  for (const [i, j] of annuels) {
    const a = i === null ? null : avant.annuels[i]
    const b = j === null ? null : apres.annuels[j]
    if (!a && b) c.push({ quoi: `${b.nom} (chaque année), ajouté`, apres: da(b.prix_an) })
    else if (a && !b) c.push({ quoi: `${a.nom} (chaque année), retiré`, avant: da(a.prix_an) })
    else if (a && b && a.prix_an !== b.prix_an) c.push({ quoi: `${b.nom}, prix par an`, avant: da(a.prix_an), apres: da(b.prix_an) })
  }
  if (ordreChange(annuels)) c.push({ quoi: 'Ordre des paiements annuels modifié' })
  if (avant.premiere_echeance !== apres.premiere_echeance)
    c.push({ quoi: 'Première échéance', avant: dateFr(avant.premiere_echeance) || 'aucune', apres: dateFr(apres.premiere_echeance) || 'aucune' })

  if (avant.remise_type !== apres.remise_type || avant.remise_valeur !== apres.remise_valeur)
    c.push({ quoi: 'Remise sur le total', avant: remiseTexte(avant), apres: remiseTexte(apres) })
  if (avant.acompte_pct !== apres.acompte_pct) c.push({ quoi: 'Acompte à la commande', avant: pourcent(avant.acompte_pct), apres: pourcent(apres.acompte_pct) })
  if (avant.mention_tva !== apres.mention_tva) c.push({ quoi: 'Mention de TVA modifiée' })
  if (JSON.stringify(avant.plan) !== JSON.stringify(apres.plan)) c.push({ quoi: !avant.plan ? 'Plan ajouté' : !apres.plan ? 'Plan retiré' : 'Plan modifié' })
  if (avant.total !== apres.total) c.push({ quoi: 'Total du devis', avant: da(avant.total), apres: da(apres.total) })
  return c
}

// Les lignes du devis à marquer face à la dernière version envoyée : « Modifié » (avec l'ancien prix et l'ancien total
// quand ils ont changé) ou « Ajouté ». Une marque par ligne, dans l'ordre des lignes.
export type MarqueLigne = { etat: 'modifie' | 'ajoute'; prixAvant?: number; netAvant?: number }

export function marquesLignes(avant: ContenuDevis, lignes: LigneVersion[]): (MarqueLigne | null)[] {
  const marques: (MarqueLigne | null)[] = lignes.map(() => null)
  for (const [i, j] of apparier(avant.lignes.map((l) => l.designation), lignes.map((l) => l.designation))) {
    if (j === null) continue
    if (i === null) {
      marques[j] = { etat: 'ajoute' }
      continue
    }
    const a = avant.lignes[i]
    const b = lignes[j]
    if (ligneChangee(a, b))
      marques[j] = {
        etat: 'modifie',
        prixAvant: a.prix_unitaire !== b.prix_unitaire ? a.prix_unitaire : undefined,
        netAvant: a.net !== b.net ? a.net : undefined,
      }
  }
  return marques
}

// Le devis tel qu'il était dans une version, pour son PDF : le contenu figé, sur la fiche actuelle du devis.
export function devisDeLaVersion(devis: Devis, c: ContenuDevis): Devis {
  return {
    ...devis,
    client_id: c.client_id || devis.client_id,
    client_nom: c.client_nom || devis.client_nom,
    date: c.date || devis.date,
    valable_jusqu: c.valable_jusqu,
    acompte_pct: c.acompte_pct,
    premiere_echeance: c.premiere_echeance,
    mention_tva: c.mention_tva,
    total: c.total,
    total_annuel: c.total_annuel,
    remise_type: c.remise_type,
    remise_valeur: c.remise_valeur,
    sous_total: c.sous_total,
    remise_globale: c.remise_globale,
    lignes: c.lignes.map((l) => ({ ...l, service_id: null })),
    annuels: c.annuels.map((a) => ({ ...a, cout_an: 0 })),
    plan: c.plan,
  }
}
