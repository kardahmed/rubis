// Calculs communs : lignes de devis et de facture, droit de timbre, état d'une facture, dates, montant en lettres.

// ---------- Dates (chaînes AAAA-MM-JJ, comme dans la base) ----------

const EN_ALGERIE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers', year: 'numeric', month: '2-digit', day: '2-digit' })

// La date du jour en Algérie, quel que soit le fuseau du serveur.
export const aujourdhui = () => EN_ALGERIE.format(new Date())

// Le jour, en Algérie, d'un instant enregistré par la base (2026-11-29T23:30:00Z -> 2026-11-30).
export const jourDe = (instant: string) => {
  const d = new Date(instant)
  return Number.isNaN(d.getTime()) ? instant.slice(0, 10) : EN_ALGERIE.format(d)
}

const versDate = (iso: string) => new Date(`${iso}T00:00:00Z`)
const versIso = (d: Date) => d.toISOString().slice(0, 10)

export const estDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(versDate(v).getTime())

// 2026-11-27 -> 27/11/2026
export const dateFr = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')

export const ajouterJours = (iso: string, n: number) => {
  const d = versDate(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return versIso(d)
}

export const ajouterAns = (iso: string, n: number) => {
  const d = versDate(iso)
  d.setUTCFullYear(d.getUTCFullYear() + n)
  return versIso(d)
}

// Nombre de jours de `debut` à `fin` (négatif si `fin` est passée).
export const joursEntre = (debut: string, fin: string) =>
  Math.round((versDate(fin).getTime() - versDate(debut).getTime()) / 86_400_000)

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
export const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
export const nomMois = (iso: string) => MOIS[Number(iso.slice(5, 7)) - 1]

// 2026-11-29 -> Dimanche 29 novembre 2026
export const dateLongue = (iso: string) => {
  const d = versDate(iso)
  const jour = JOURS[d.getUTCDay()]
  return `${jour[0].toUpperCase()}${jour.slice(1)} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

// ---------- Lignes ----------

export type RemiseType = 'pct' | 'da' | null

export type LigneCalculee = {
  service_id: string | null
  designation: string
  description: string
  quantite: number
  unite: string
  prix_unitaire: number
  remise_type: RemiseType
  remise_valeur: number
  brut: number
  remise: number
  net: number
}

const entier = (v: string) => {
  const chiffres = v.replace(/[^\d]/g, '')
  return chiffres ? Math.min(parseInt(chiffres, 10), 2_000_000_000) : 0
}

// Une remise se saisit en pourcentage (« 10 % ») ou en dinars (« 5 000 »).
export const lireRemise = (saisie: string): { type: RemiseType; valeur: number } => {
  const t = saisie.trim()
  if (!t) return { type: null, valeur: 0 }
  if (t.includes('%')) {
    const n = parseFloat(t.replace(/[^\d,.]/g, '').replace(',', '.'))
    return Number.isFinite(n) && n > 0 ? { type: 'pct', valeur: Math.min(n, 100) } : { type: null, valeur: 0 }
  }
  const n = entier(t)
  return n > 0 ? { type: 'da', valeur: n } : { type: null, valeur: 0 }
}

// Ce qu'on affiche dans le champ Remise d'une ligne enregistrée.
export const ecrireRemise = (type: RemiseType, valeur: number) =>
  type === 'pct' ? `${String(Number(valeur)).replace('.', ',')} %` : type === 'da' ? String(Math.round(valeur)) : ''

export const lireQuantite = (saisie: string) => {
  const n = parseFloat(saisie.replace(/[^\d,.]/g, '').replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? Math.min(Math.round(n * 100) / 100, 100_000) : 1
}

export function calculerLigne(l: {
  service_id?: string | null
  designation: string
  description?: string
  quantite: string | number
  unite?: string
  prix: string | number
  remise?: string
}): LigneCalculee {
  const quantite = typeof l.quantite === 'number' ? l.quantite : lireQuantite(l.quantite)
  const prix_unitaire = typeof l.prix === 'number' ? Math.round(l.prix) : entier(l.prix)
  const { type, valeur } = lireRemise(l.remise ?? '')
  const brut = Math.round(quantite * prix_unitaire)
  const remise = type === 'pct' ? Math.round((brut * valeur) / 100) : type === 'da' ? Math.min(valeur, brut) : 0
  return {
    service_id: l.service_id ?? null,
    designation: l.designation.trim().slice(0, 160),
    description: (l.description ?? '').trim().slice(0, 300),
    quantite,
    unite: l.unite ?? '',
    prix_unitaire,
    remise_type: type,
    remise_valeur: valeur,
    brut,
    remise,
    net: brut - remise,
  }
}

// Remise sur le total d'un devis, en DA : un pourcentage du sous-total, ou un montant jamais plus grand que lui.
export const montantRemiseGlobale = (sousTotal: number, type: RemiseType | undefined, valeur: number) =>
  type === 'pct' ? Math.round((sousTotal * Math.min(100, valeur)) / 100) : type === 'da' ? Math.min(Math.round(valeur), sousTotal) : 0

export const totaux = (lignes: { brut: number; remise: number; net: number }[]) => ({
  brut: lignes.reduce((a, l) => a + l.brut, 0),
  remise: lignes.reduce((a, l) => a + l.remise, 0),
  total: lignes.reduce((a, l) => a + l.net, 0),
})

// « 2 mois », « 1 », « 1,5 »
export const ecrireQuantite = (quantite: number, unite: string) =>
  `${String(Number(quantite)).replace('.', ',')}${unite ? ` ${unite}` : ''}`

// ---------- Droit de timbre sur un paiement en espèces ----------

export type Taux = [number, number, number]
export const TAUX_DEFAUT: Taux = [1, 1.5, 2]

// Taux selon le montant : jusqu'à 30 000 DA, de 30 001 à 100 000 DA, au-delà.
export const tauxTimbre = (montant: number, taux: Taux = TAUX_DEFAUT) =>
  montant <= 30_000 ? taux[0] : montant <= 100_000 ? taux[1] : taux[2]

// Par tranche de 100 DA ou fraction, 5 DA au minimum, rien jusqu'à 300 DA.
export const timbre = (montant: number, taux: Taux = TAUX_DEFAUT) => {
  if (montant <= 300) return 0
  return Math.max(5, Math.round(Math.ceil(montant / 100) * tauxTimbre(montant, taux)))
}

// ---------- État d'une facture ----------

export type EtatFacture = 'brouillon' | 'annulee' | 'payee' | 'partielle' | 'nonpayee' | 'retard'

export const etatFacture = (f: { statut?: string; reste: number; paye: number; echeance: string; total?: number; avoir?: number }, jour: string) => {
  if (f.statut === 'brouillon') return { etat: 'brouillon' as EtatFacture, retard: 0 }
  // Annulée quand ses avoirs couvrent tout son montant.
  if ((f.avoir ?? 0) > 0 && (f.avoir ?? 0) >= (f.total ?? Infinity)) return { etat: 'annulee' as EtatFacture, retard: 0 }
  if (f.reste <= 0) return { etat: 'payee' as EtatFacture, retard: 0 }
  const retard = joursEntre(f.echeance, jour)
  if (retard > 0) return { etat: 'retard' as EtatFacture, retard }
  return { etat: (f.paye > 0 ? 'partielle' : 'nonpayee') as EtatFacture, retard: 0 }
}

// ---------- Tranches d'un devis ----------

// Ce qui est écrit par défaut sur une facture de tranche quand on choisit « une seule ligne ».
export const LIGNE_UNIQUE = {
  designation: 'Prestation de publicité en ligne',
  description: 'Conception, gestion et optimisation de campagnes publicitaires en ligne',
}

// Remise sur le total d'un devis, répartie sur ses lignes (au prorata de chaque ligne, la dernière prend l'arrondi) :
// la facture garde le détail, et chaque ligne porte sa part de la remise dans sa colonne Remise.
export const repartirRemise = (lignes: LigneCalculee[], remise: number): LigneCalculee[] => {
  const total = lignes.reduce((a, l) => a + l.net, 0)
  if (remise <= 0 || total <= 0) return lignes
  const aRepartir = Math.min(remise, total)
  let reste = aRepartir
  const derniere = lignes.reduce((k, l, i) => (l.net > 0 ? i : k), -1)
  return lignes.map((l, i) => {
    if (l.net <= 0) return l
    const part = i === derniere ? reste : Math.min(l.net, Math.round((l.net * aRepartir) / total))
    reste -= part
    const r = l.remise + part
    return { ...l, remise_type: 'da', remise_valeur: r, remise: r, net: l.brut - r }
  })
}

// Montants proposés : deux tranches suivent l'acompte du devis, sinon des parts égales. La dernière prend le reste.
export const tranchesParDefaut = (total: number, nombre: number, acomptePct: number): number[] => {
  if (nombre <= 1) return [total]
  if (nombre === 2 && acomptePct > 0 && acomptePct < 100) {
    const premiere = Math.round((total * acomptePct) / 100)
    return [premiere, total - premiere]
  }
  const part = Math.floor(total / nombre)
  return Array.from({ length: nombre }, (_, i) => (i === nombre - 1 ? total - part * (nombre - 1) : part))
}

const ligneSimple = (designation: string, description: string, montant: number, service_id: string | null = null): LigneCalculee => ({
  service_id,
  designation,
  description,
  quantite: 1,
  unite: '',
  prix_unitaire: montant,
  remise_type: null,
  remise_valeur: 0,
  brut: montant,
  remise: 0,
  net: montant,
})

// Lignes de chaque facture de tranche. La somme des montants doit valoir le total des lignes du devis.
// « unique » : une seule ligne, du montant de la tranche.
// « detail » : les lignes du devis. En plusieurs tranches, chaque ligne est partagée au prorata :
// chaque facture tombe juste sur le montant de sa tranche, et chaque ligne retrouve son total sur l'ensemble.
// Rend null si le partage ne tombe pas juste (montants trop petits).
export const lignesDesTranches = (
  lignes: LigneCalculee[],
  montants: number[],
  mode: 'unique' | 'detail',
  unique: { designation: string; description: string },
): LigneCalculee[][] | null => {
  if (mode === 'unique') return montants.map((m) => [ligneSimple(unique.designation, unique.description, m)])
  if (montants.length === 1) return [lignes]
  const total = lignes.reduce((a, l) => a + l.net, 0)
  if (total <= 0) return null
  const derniere = lignes.length - 1
  const pris = lignes.map(() => 0)
  const tranches = montants.map((montant, i) => {
    let reste = montant
    return lignes.map((l, j) => {
      const part = i === montants.length - 1 ? l.net - pris[j] : j === derniere ? reste : Math.round((l.net * montant) / total)
      pris[j] += part
      reste -= part
      return ligneSimple(l.designation, l.description, part, l.service_id)
    })
  })
  return tranches.every((t) => t.every((l) => l.net >= 0)) ? tranches : null
}

// ---------- Montant en lettres ----------

const UNITES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize']
const DIZAINES = ['', 'dix', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt']

// `pluriel` : faux devant « mille », où « quatre-vingt » et « cent » ne prennent pas de s.
const sousCent = (n: number, pluriel: boolean): string => {
  if (n < 17) return UNITES[n]
  if (n < 20) return `dix-${UNITES[n - 10]}`
  const d = Math.floor(n / 10)
  const u = n % 10
  if (d === 7 || d === 9) return d === 7 && u === 1 ? 'soixante et onze' : `${DIZAINES[d]}-${sousCent(10 + u, pluriel)}`
  if (u === 0) return d === 8 ? `quatre-vingt${pluriel ? 's' : ''}` : DIZAINES[d]
  if (u === 1 && d !== 8) return `${DIZAINES[d]} et un`
  return `${DIZAINES[d]}-${UNITES[u]}`
}

const sousMille = (n: number, pluriel: boolean): string => {
  const c = Math.floor(n / 100)
  const r = n % 100
  if (c === 0) return sousCent(r, pluriel)
  const cent = c === 1 ? 'cent' : `${UNITES[c]} cent${r === 0 && pluriel ? 's' : ''}`
  return r === 0 ? cent : `${cent} ${sousCent(r, pluriel)}`
}

// 323200 -> « trois cent vingt-trois mille deux cents »
export const enLettres = (montant: number): string => {
  const n = Math.max(0, Math.round(montant))
  if (n === 0) return UNITES[0]
  const milliards = Math.floor(n / 1_000_000_000)
  const millions = Math.floor((n % 1_000_000_000) / 1_000_000)
  const milliers = Math.floor((n % 1_000_000) / 1000)
  const reste = n % 1000
  const parts: string[] = []
  if (milliards) parts.push(`${sousMille(milliards, true)} milliard${milliards > 1 ? 's' : ''}`)
  if (millions) parts.push(`${sousMille(millions, true)} million${millions > 1 ? 's' : ''}`)
  if (milliers) parts.push(milliers === 1 ? 'mille' : `${sousMille(milliers, false)} mille`)
  if (reste) parts.push(sousMille(reste, true))
  return parts.join(' ')
}

export const enDinars = (montant: number) => {
  const lettres = enLettres(montant)
  const liaison = /(million|milliard)s?$/.test(lettres) ? ' de' : ''
  return `${lettres}${liaison} dinar${Math.round(montant) > 1 ? 's' : ''} algérien${Math.round(montant) > 1 ? 's' : ''}`
}

// ---------- Mes frais ----------

// Prochain paiement d'un abonnement : la date enregistrée, avancée d'un mois ou d'un an tant qu'elle est passée.
export const prochainPaiement = (date: string | null, rythme: 'mensuel' | 'annuel', jour: string) => {
  if (!date) return null
  let d = date
  for (let i = 0; d < jour && i < 600; i++) {
    if (rythme === 'annuel') d = ajouterAns(d, 1)
    else {
      const x = new Date(`${d}T00:00:00Z`)
      x.setUTCMonth(x.getUTCMonth() + 1)
      d = x.toISOString().slice(0, 10)
    }
  }
  return d
}

export const parAn = (f: { rythme: 'mensuel' | 'annuel'; montant: number }) => (f.rythme === 'mensuel' ? f.montant * 12 : f.montant)

// Facture d'un devis par activités de la carte (demandé le 09/12/2026) : une ligne par activité cochée, rien du détail du devis.
// Chaque tranche reçoit sa part de chaque activité, au prorata de son montant ; l'activité qui a le plus à placer prend l'arrondi,
// et la dernière tranche prend ce qui reste : chaque tranche tombe juste.
export const lignesActivites = (activites: { nom: string; code: string; montant: number }[], tranches: number[]): LigneCalculee[][] | null => {
  const actives = activites.filter((a) => a.montant > 0)
  const total = actives.reduce((s, a) => s + a.montant, 0)
  if (!actives.length || total !== tranches.reduce((s, t) => s + t, 0)) return null
  const restes = actives.map((a) => a.montant)
  const parts = tranches.map((t, i) => {
    if (i === tranches.length - 1) return [...restes]
    const p = actives.map((a) => Math.floor((a.montant * t) / total))
    const ecart = t - p.reduce((s, x) => s + x, 0)
    p[restes.indexOf(Math.max(...restes))] += ecart
    p.forEach((x, k) => (restes[k] -= x))
    return p
  })
  if (parts.some((p) => p.some((x) => x < 0))) return null
  return parts.map((p) =>
    actives
      .map((a, k) => ({ a, m: p[k] }))
      .filter(({ m }) => m > 0)
      .map(({ a, m }) => calculerLigne({ designation: a.nom, description: a.code ? `Code activité ${a.code}` : '', quantite: 1, prix: m })),
  )
}
