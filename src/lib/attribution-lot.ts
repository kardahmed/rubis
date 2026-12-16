// Attribution en lot (ligne 10, maquette validée le 15/12/2026) : Rubis lit le client et le numéro de bon de commande
// dans le nom de la campagne, ou dans son tag Meta. Ce fichier ne lit rien dans la base : il reconnaît, puis il range.
import { ETATS_BUDGET } from './budgets'
import type { Budget, Client } from './types'

const sansAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
// Ce qui ne distingue pas un client d'un autre : la forme de la société, les mots de liaison.
const VIDES = new Set(['sarl', 'eurl', 'spa', 'sas', 'sasu', 'snc', 'ste', 'societe', 'groupe', 'group', 'ets', 'etablissement', 'etablissements', 'entreprise', 'agence', 'promotion', 'les', 'des', 'the', 'and', 'pour', 'avec', 'chez'])
// Les mots d'un texte : sans accent, l'apostrophe collée (« Hey'u » se lit « heyu »), sans chiffres seuls ni mots vides.
const jetons = (s: string) =>
  sansAccent(s)
    .replace(/['’`]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((m) => m && !VIDES.has(m) && !/^\d+$/.test(m))

// Un numéro de bon de commande écrit dans un nom : « BON DE COMMANDE N°: 202523412 », « BDC.N°: 202523409 », « BC 2026-011 », « BC2026-005 ».
export function lireNumero(texte: string): string | null {
  const m = /\b(?:bon\s+de\s+commande|bdc|bc)\s*[.:]?\s*(?:n\s*[°ºo]?\s*[.:]?\s*)?[:#]?\s*((?:bc\s*)?\d{4,}(?:\s*-\s*\d+)?)/i.exec(sansAccent(texte).replace(/n°/g, 'n°'))
  return m ? m[1].replace(/\s+/g, '').replace(/^bc/i, '') : null
}
// Deux numéros sont les mêmes à l'écriture près : « BC 2026-011 », « BC2026-011 » et « 2026-011 ».
export const cleNumero = (n: string | null | undefined) => sansAccent(n ?? '').replace(/^bc/, '').replace(/[^a-z0-9]/g, '')
// Les numéros que porte un document : le sien, et chacun des siens quand il en réunit plusieurs (« 202523413 & 202523414 »).
export const clesDuNumero = (n: string | null | undefined) =>
  [...new Set([cleNumero(n), ...(n ?? '').split(/[&+,;/]|\bet\b/i).filter((x) => x.replace(/\D/g, '').length >= 6).map((x) => cleNumero(x))])].filter(Boolean)

// Les façons d'écrire un client dans un nom de campagne : son nom sans la forme de la société (« BENZAMIA » pour « SARL BENZAMIA
// PROMOTION », « M Z IMMO »), et chaque partie d'un nom à tiret (« NEW DESIGN OFFICE » et « NDO » pour « EURL NEW DESIGN OFFICE — NDO »).
type Ecriture = { colle: string; dit: string }
function ecritures(nom: string): Ecriture[] {
  const vues = new Set<string>()
  return [nom, ...nom.split(/\s+[—–-]\s+|[|/]/)].flatMap((partie) => {
    const gardes = partie.split(/\s+/).filter((m) => jetons(m).length > 0)
    const colle = gardes.map((m) => jetons(m).join('')).join('')
    if (colle.length < 3 || vues.has(colle)) return []
    vues.add(colle)
    return [{ colle, dit: gardes.join(' ') }]
  })
}
// L'écriture d'un client qui se lit dans un texte, mots entiers et à la suite : « MZ.IMMO » pour « M Z IMMO », « HEY'U PARIS »
// pour « Hey'u Paris ». Un mot seul d'un nom à plusieurs mots (« DESIGN », « IMMO », « PARIS ») ne suffit pas : trop de noms le portent.
function ecritureLue(nom: string, texte: string): Ecriture | null {
  const mots = jetons(texte)
  let trouvee: Ecriture | null = null
  for (const e of ecritures(nom)) {
    if (trouvee && e.colle.length <= trouvee.colle.length) continue
    for (let i = 0; i < mots.length && trouvee !== e; i += 1) {
      let suite = ''
      for (let j = i; j < mots.length && suite.length < e.colle.length; j += 1) suite += mots[j]
      if (suite === e.colle) trouvee = e
    }
  }
  return trouvee
}

// Le client dont le nom se lit dans un texte. Si deux clients s'y lisent, celui dont le nom lu est le plus long ;
// à égalité, aucun : mieux vaut laisser choisir.
export function lireClient<T extends { id: string; nom: string }>(texte: string, clients: T[]): T | null {
  let meilleur: { c: T; n: number } | null = null
  let rival = 0
  for (const c of clients) {
    const n = ecritureLue(c.nom, texte)?.colle.length ?? 0
    if (n === 0) continue
    if (!meilleur || n > meilleur.n) {
      rival = Math.max(rival, meilleur?.n ?? 0)
      meilleur = { c, n }
    } else rival = Math.max(rival, n)
  }
  return meilleur && meilleur.n > rival ? meilleur.c : null
}

// « source » : où Rubis a lu. « nom+tag » : le numéro dans le nom, le client dans un tag.
export type Lu<C> = { client: C | null; numero: string | null; source: 'nom' | 'tag' | 'nom+tag' | 'rien' }
// Ce que Rubis lit d'une campagne : d'abord dans son nom, sinon dans ses tags.
export function lireCampagne<C extends { id: string; nom: string }>(nom: string, tags: string[], clients: C[]): Lu<C> {
  const numero = lireNumero(nom)
  const client = lireClient(nom, clients)
  if (client || numero) {
    // Le client manque dans le nom : un tag peut le donner.
    const duTag = client ? null : tags.map((t) => lireClient(t, clients)).find(Boolean)
    return { client: client ?? duTag ?? null, numero, source: duTag ? 'nom+tag' : 'nom' }
  }
  for (const t of tags) {
    const c = lireClient(t, clients)
    const n = lireNumero(t)
    if (c || n) return { client: c, numero: n, source: 'tag' }
  }
  return { client: null, numero: null, source: 'rien' }
}

// ---------- Ranger : chaque campagne non attribuée va dans le groupe de son client et de son bon de commande ----------

export type LigneLot = { id: string; nom: string; lu: string; source: 'le nom' | 'le tag Meta' | 'le nom et le tag Meta' | 'rien'; depense: number | null; depenseDite: string; note: string }
export type GroupeLot = {
  cle: string
  titre: string
  sous: string
  // Prêt : son bon de commande est trouvé. À créer : il n'existe pas encore. À choisir : Rubis ne tranche pas. Bloqué : rien à faire ici.
  etat: 'pret' | 'creer' | 'choisir' | 'bloque'
  badge: string
  // Les bons de commande ouverts où ses campagnes peuvent aller, et celui que Rubis propose.
  budgets: { id: string; nom: string; court: string; reste: number }[]
  budget: string
  creer: { href: string; label: string } | null
  // « et 12 autres campagnes du même bon de commande ».
  autres: string
  lignes: LigneLot[]
}

// Une campagne de Meta sans bon de commande : son nom, ses tags, ce qu'elle a dépensé depuis le début (en dollars, null si inconnu).
export type CampagneLibre = { id: string; nom: string; tags: string[]; depense: number | null; depenseDite: string }
// Un budget (bon de commande ou avance) et les numéros qui le désignent : le sien, ou, pour une avance, celui de sa facture
// et celui du devis de cette facture. « nom » se lit « BC 202523412 » ou « Avance FAC 2026-006 ».
export type BonConnu = { id: string; client_id: string; numeros: string[]; nom: string; etat: Budget['etat'] }
// Un budget ouvert : « dit » ajoute son reste à répartir.
export type BonOuvert = BonConnu & { dit: string; reste: number }
type Contexte = {
  clients: Pick<Client, 'id' | 'nom' | 'budget_ads'>[]
  ouverts: BonOuvert[]
  // Tous mes budgets, ouverts ou non : un numéro lu peut être celui d'un bon terminé.
  tous: BonConnu[]
  // Le client de chaque devis, par numéro : un numéro lu peut être celui d'un devis.
  devis: Map<string, string>
  // L'adresse où revenir après avoir créé un bon de commande.
  retour: string
}

// « BC 2026-011 » se dit tel quel ; un numéro de client (« 202523412 ») prend « BC » devant.
export const direBc = (numero: string) => (/^bc/i.test(numero) ? numero : `BC ${numero}`)
// Le client tel que Rubis l'a lu : « BENZAMIA » dans un nom, « Léna Chocolat » dans un tag.
const direLu = (nom: string, textes: string[]) => textes.map((x) => ecritureLue(nom, x)).find(Boolean)?.dit ?? nom

// Le groupe d'un client, selon ce que Rubis a trouvé pour ses campagnes.
function nouveauGroupe(
  cle: string,
  c: Pick<Client, 'id' | 'nom' | 'budget_ads'>,
  o: { pret?: BonOuvert; ferme?: BonConnu; numero: string; possibles: GroupeLot['budgets']; retour: string; choix: (liste: BonOuvert[]) => GroupeLot['budgets'] },
): GroupeLot {
  const base = { cle, titre: c.nom, budgets: [] as GroupeLot['budgets'], budget: '', creer: null, lignes: [] as LigneLot[] }
  const duMeme = o.numero || o.pret ? 'du même bon de commande' : 'du même client'
  const retour = `retour=${encodeURIComponent(o.retour)}`
  // Son budget est trouvé : celui du numéro lu, ou son seul budget ouvert.
  if (o.pret) return { ...base, sous: o.pret.dit, etat: 'pret', badge: 'Prêt', budgets: o.choix([o.pret]), budget: o.pret.id, autres: 'du même bon de commande' }
  // Le numéro lu est celui d'un budget qui n'est plus ouvert.
  if (o.ferme) return { ...base, sous: `${o.ferme.nom} · ${ETATS_BUDGET[o.ferme.etat].toLowerCase()}`, etat: 'bloque', badge: 'Fermé', autres: duMeme }
  // Plusieurs budgets ouverts pour ce numéro, ou pour ce client sans numéro lu : à lui de dire lequel.
  if (o.possibles.length > 1) return { ...base, sous: o.numero ? `${direBc(o.numero)} · plusieurs budgets ouverts` : 'plusieurs bons de commande ouverts', etat: 'choisir', badge: 'À choisir', budgets: o.possibles, autres: duMeme }
  if (c.budget_ads === 'compte_client') return { ...base, sous: 'paie la pub sur son propre compte · pas de bon de commande', etat: 'bloque', badge: 'Sans bon de commande', autres: duMeme }
  // Le numéro lu n'est pas encore dans Rubis. En mode « Bon de commande », le bon se crée avec ce numéro ;
  // en mode « Payé d'avance », le budget s'ouvre sur la facture d'avance payée.
  if (o.numero && c.budget_ads === 'bc')
    return { ...base, sous: `${direBc(o.numero)} · pas encore dans Rubis`, etat: 'creer', badge: 'Bon de commande à créer', creer: { href: `/clients/${c.id}/budget?numero=${encodeURIComponent(o.numero)}&${retour}`, label: `Créer le bon de commande ${o.numero}` }, autres: duMeme }
  if (o.numero) return { ...base, sous: `${direBc(o.numero)} · pas encore de budget dans Rubis`, etat: 'creer', badge: 'Budget à ajouter', creer: { href: `/clients/${c.id}/budget?${retour}`, label: 'Ajouter un budget payé d’avance' }, autres: duMeme }
  return c.budget_ads === 'bc'
    ? { ...base, sous: 'pas de bon de commande ouvert', etat: 'creer', badge: 'Bon de commande à créer', creer: { href: `/clients/${c.id}/budget?${retour}`, label: 'Créer un bon de commande' }, autres: duMeme }
    : { ...base, sous: 'pas de budget payé d’avance ouvert', etat: 'creer', badge: 'Budget à ajouter', creer: { href: `/clients/${c.id}/budget?${retour}`, label: 'Ajouter un budget payé d’avance' }, autres: duMeme }
}

export function rangerLot(campagnes: CampagneLibre[], ctx: Contexte): GroupeLot[] {
  const client = new Map(ctx.clients.map((c) => [c.id, c]))
  const choix = (liste: BonOuvert[], avecClient = false) =>
    liste.map((b) => ({ id: b.id, nom: avecClient ? `${client.get(b.client_id)?.nom} · ${b.dit}` : b.dit, court: avecClient ? `${client.get(b.client_id)?.nom} · ${b.nom}` : b.nom, reste: b.reste }))
  const lues = campagnes.map((m) => ({ m, lu: lireCampagne(m.nom, m.tags, ctx.clients) }))
  // Un numéro que plusieurs campagnes portent : si un seul client se lit dans leurs noms, c'est le client de ce numéro.
  const freres = new Map<string, Set<string>>()
  for (const { lu } of lues) if (lu.numero && lu.client) freres.set(cleNumero(lu.numero), (freres.get(cleNumero(lu.numero)) ?? new Set()).add(lu.client.id))
  const groupes = new Map<string, GroupeLot>()
  for (const { m, lu } of lues) {
    const cle = lu.numero ? cleNumero(lu.numero) : ''
    // Les budgets ouverts que ce numéro désigne ; sinon un budget qui n'est plus ouvert.
    const duNumeroOuverts = cle ? ctx.ouverts.filter((b) => b.numeros.includes(cle)) : []
    const ferme = cle && duNumeroOuverts.length === 0 ? ctx.tous.find((b) => b.etat !== 'ouvert' && b.numeros.includes(cle)) : undefined
    // Un numéro connu de Rubis (un budget, un devis) désigne son client, même si le nom de la campagne en dit un autre.
    const duNumero = duNumeroOuverts[0]?.client_id ?? ferme?.client_id ?? (cle ? ctx.devis.get(cle) : undefined)
    const desFreres = cle && freres.get(cle)?.size === 1 ? [...freres.get(cle)!][0] : undefined
    const c = client.get(duNumero ?? lu.client?.id ?? desFreres ?? '')
    const autre = !!lu.client && !!c && c.id !== lu.client.id
    const ligne: LigneLot = {
      id: m.id,
      nom: m.nom || 'Campagne sans nom',
      lu: [lu.client ? direLu(lu.client.nom, [m.nom, ...m.tags]) : '', lu.numero].filter(Boolean).join(' · '),
      source: lu.source === 'nom' ? 'le nom' : lu.source === 'tag' ? 'le tag Meta' : lu.source === 'nom+tag' ? 'le nom et le tag Meta' : 'rien',
      depense: m.depense,
      depenseDite: m.depenseDite,
      note: autre ? `${lu.source === 'nom' ? 'Le nom' : 'Le tag Meta'} dit ${direLu(lu.client!.nom, [m.nom, ...m.tags])} ; le numéro ${lu.numero} est celui de ${c!.nom}.` : !lu.client && c ? 'Le client vient du numéro de bon de commande.' : '',
    }

    let g: GroupeLot
    if (!c) {
      g = groupes.get('choisir') ?? { cle: 'choisir', titre: 'À choisir', sous: 'Rubis n’a trouvé ni client ni numéro', etat: 'choisir', badge: '', budgets: choix(ctx.ouverts, true), budget: '', creer: null, autres: '', lignes: [] }
    } else {
      const duClient = ctx.ouverts.filter((b) => b.client_id === c.id)
      const numero = cle ? lu.numero! : ''
      // Avec un numéro lu, seulement le budget de ce numéro ; sans numéro, le seul budget ouvert du client.
      const possibles = numero ? duNumeroOuverts : duClient
      const pret = possibles.length === 1 ? possibles[0] : undefined
      const cleGroupe = `${c.id}|${pret ? pret.id : ferme ? `f:${cle}` : numero ? `n:${cle}` : ''}`
      g = groupes.get(cleGroupe) ?? nouveauGroupe(cleGroupe, c, { pret, ferme, numero, possibles: choix(possibles), retour: ctx.retour, choix })
    }
    groupes.set(g.cle, g)
    g.lignes.push(ligne)
  }
  const rang = { pret: 0, creer: 1, choisir: 2, bloque: 3 }
  const liste = [...groupes.values()].sort((a, b) => Number(a.cle === 'choisir') - Number(b.cle === 'choisir') || rang[a.etat] - rang[b.etat] || a.titre.localeCompare(b.titre, 'fr') || a.sous.localeCompare(b.sous, 'fr'))
  for (const g of liste) g.lignes.sort((a, b) => (b.depense ?? 0) - (a.depense ?? 0))
  return liste
}
