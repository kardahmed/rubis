import { LANGUES, GENRES, PLACEMENTS_META, compatible, placementsLibres, lireAudience, lirePlacements, resumeAudience, type AudienceMeta, type PlacementsMeta } from './meta'
import { OBJECTIFS, PAYS, WILAYAS, ecrireZone, limiteDe, lireZone, nomCampagne, objectifCalcule, partiesObjectif, performancesDe, type Limites } from './ads'

// Le plan média qu'une agence partenaire crée pour un de ses clients, tel qu'elle le saisit : budgets en dinars, à son prix.
// Réglée sur « Les campagnes », elle s'arrête à la campagne (avec son lien et son créatif) ; sur « Tout », elle crée aussi
// les ad sets et les ads, et choisit CBO ou ABO. Elle ne voit ni les comptes pub, ni les coûts, ni les dollars.

// Le texte et le titre de la pub partent à Meta avec le créatif.
export type AdPlan = { lien_url: string; drive_url: string; texte: string; titre: string }
export type AdSetPlan = { ciblage: string; budget: number; audience: AudienceMeta | null; placements: PlacementsMeta | null; ads: AdPlan[] }
export type CampagnePlan = {
  plateforme: string
  objectif: string
  lieu: string
  zone: string
  // CBO : le budget de la campagne. ABO : le total de ses ad sets.
  budget: number
  debut: string
  fin: string
  mode: 'cbo' | 'abo'
  // « Les campagnes » : le lien de destination et le créatif sont sur la campagne. « Tout » : ils sont sur chaque ad.
  lien_url: string
  drive_url: string
  adsets: AdSetPlan[]
}
export type NiveauPlan = 'campagnes' | 'tout'
export type EtatPlan = 'brouillon' | 'envoye' | 'refuse' | 'accepte'
export type PlanAgence = {
  id: string
  niveau: NiveauPlan
  etat: EtatPlan
  campagnes: CampagnePlan[]
  cree_le: string
  envoye_le: string | null
  motif: string
  detail: string
  repondu_le: string | null
}

export const ETATS_PLAN: Record<EtatPlan, string> = { brouillon: 'Brouillon', envoye: 'En attente de validation', refuse: 'Refusé', accepte: 'Accepté' }
// Les motifs de refus prêts, puis une précision.
export const MOTIFS_REFUS = ['Objectif à corriger', 'Lien cassé', 'Créatif manquant', 'Budget trop bas', 'Autre motif']

export const nouvelAd = (): AdPlan => ({ lien_url: '', drive_url: '', texte: '', titre: '' })
export const nouvelAdSet = (): AdSetPlan => ({ ciblage: '', budget: 0, audience: null, placements: null, ads: [nouvelAd()] })
export const nouvelleCampagne = (plateforme = ''): CampagnePlan => ({
  plateforme,
  objectif: '',
  lieu: '',
  zone: '',
  budget: 0,
  debut: '',
  fin: '',
  mode: 'cbo',
  lien_url: '',
  drive_url: '',
  adsets: [],
})

// Le budget d'une campagne : en ABO, le total de ses ad sets.
export const budgetCampagne = (c: Pick<CampagnePlan, 'mode' | 'budget' | 'adsets'>) => (c.mode === 'abo' ? c.adsets.reduce((s, a) => s + (a.budget || 0), 0) : c.budget || 0)
export const totalPlan = (campagnes: CampagnePlan[]) => campagnes.reduce((s, c) => s + budgetCampagne(c), 0)

// Nom d'une campagne du plan : celui qu'elle prendra (numéro du bon de commande, jour de création du plan, plateforme, objectif, ordre).
export const nomPlan = (bc: string, jour: string, c: Pick<CampagnePlan, 'plateforme' | 'objectif'>, ordre: number) =>
  c.plateforme && c.objectif ? nomCampagne(bc, jour, c.plateforme, c.objectif, ordre) : ''

// La zone d'une campagne Meta réglée sur « Tout » : les lieux de ses ad sets réunis.
export function zoneDesAdsets(adsets: AdSetPlan[]) {
  const zones = adsets.map((a) => lireZone(a.audience?.lieux ?? ''))
  return ecrireZone([...new Set(zones.flatMap((z) => z.inclus))], [...new Set(zones.flatMap((z) => z.exclus))])
}

// Ce qu'est le lien de destination : un site web (il prend des UTM), WhatsApp, un autre lien (messagerie, réseau social), ou rien.
export function typeDeLien(url: string): 'site' | 'whatsapp' | 'autre' | 'aucun' {
  if (!url) return 'aucun'
  let hote = ''
  try {
    hote = new URL(url).hostname.toLowerCase()
  } catch {
    return 'autre'
  }
  if (/(^|\.)(wa\.me|whatsapp\.com)$/.test(hote)) return 'whatsapp'
  if (/(^|\.)(m\.me|messenger\.com|instagram\.com|ig\.me|facebook\.com|fb\.me)$/.test(hote)) return 'autre'
  return 'site'
}
export const sansUtm = (url: string) => (typeDeLien(url) === 'whatsapp' ? 'Pas d’UTM : la destination est WhatsApp.' : url ? 'Pas d’UTM : la destination n’est pas un site web.' : 'Pas de lien de destination : pas d’UTM.')

// Un lien qu'on peut ouvrir sans risque : https seulement.
export const LIEN_SUR = /^https:\/\/[^\s<>"'`]{1,490}$/i
export const lienSur = (url: string | null | undefined) => (url && LIEN_SUR.test(url) ? url : null)

// En vrai budget pub : la part du bon de commande en dollars, au centime inférieur (le total ne dépasse jamais le bon de commande).
export const versDollars = (da: number, budgetBc: number, dollarsBc: number) => (budgetBc > 0 && da > 0 ? Math.floor(((da * dollarsBc) / budgetBc) * 100) / 100 : 0)

// Le vrai budget pub d'une campagne de l'agence, et en ABO celui de chacun de ses ad sets (le dernier prend le centime qui reste),
// avec l'objectif calculé qui en découle au coût retenu.
export function calculCampagne(c: CampagnePlan, budgetBc: number, dollarsBc: number, cout: number | null, cpm: boolean) {
  const usd = versDollars(budgetCampagne(c), budgetBc, dollarsBc)
  const parts = c.mode === 'abo' ? c.adsets.map((a) => versDollars(a.budget, budgetBc, dollarsBc)) : []
  if (parts.length) parts[parts.length - 1] = Math.round((usd - parts.slice(0, -1).reduce((s, x) => s + x, 0)) * 100) / 100
  const objectifs = cout && cout > 0 ? parts.map((x) => objectifCalcule(x, cout, cpm)) : parts.map(() => 0)
  const objectif = !cout || cout <= 0 ? 0 : c.mode === 'abo' ? objectifs.reduce((s, x) => s + x, 0) : objectifCalcule(usd, cout, cpm)
  return { usd, adsets: parts.map((x, j) => ({ usd: x, objectif: objectifs[j] })), objectif }
}

// ---------- Lecture et contrôle d'un plan reçu ----------

export type ContextePlan = { niveau: NiveauPlan; plateformes: string[]; limites: Limites; budget: number }

const DATE = /^\d{4}-\d{2}-\d{2}$/
const INVISIBLES = /[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g
// Un texte sur plusieurs lignes : les retours à la ligne restent (trois au plus d'affilée), le reste est nettoyé.
export const texteLong = (v: unknown, max: number) =>
  typeof v === 'string'
    ? v
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((l) => l.replace(INVISIBLES, ' ').replace(/[ \t]+/g, ' ').trim())
        .join('\n')
        .replace(/\n{4,}/g, '\n\n\n')
        .trim()
        .slice(0, max)
    : ''
const chaine = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(INVISIBLES, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '')
const montant = (v: unknown) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/[^\d]/g, '')) : 0
  return Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), 100_000_000_000) : 0
}
const liste = (v: unknown, max = 30) => (Array.isArray(v) ? [...new Set(v.map((x) => chaine(x, 80)).filter(Boolean))].slice(0, max) : [])
const CONNUS = new Set([...PAYS, ...WILAYAS])
// Une zone ne garde que des pays et des wilayas de la liste, avec au moins un lieu inclus.
const zoneConnue = (z: string) => {
  const l = lireZone(z)
  const inclus = l.inclus.filter((x) => CONNUS.has(x))
  return inclus.length ? ecrireZone(inclus, l.exclus.filter((x) => CONNUS.has(x))) : ''
}
const age = (v: unknown, min: number, max: number, defaut: number) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : defaut)

export function lireAudiencePlan(a: unknown): AudienceMeta {
  const x = lireAudience(a)
  const age_de = age(x.age_de, 18, 65, 18)
  return {
    advantage: x.advantage !== false,
    lieux: zoneConnue(chaine(x.lieux, 600)),
    age_min: age(x.age_min, 18, 25, 18),
    langues: liste(x.langues).filter((l) => LANGUES.includes(l)),
    exclues: liste(x.exclues),
    age_de,
    age_a: Math.max(age(x.age_a, 18, 65, 65), age_de),
    genre: GENRES.find(([g]) => g === x.genre)?.[0] ?? 'tous',
    interets: liste(x.interets),
    audiences: liste(x.audiences),
  }
}
export function lirePlacementsPlan(p: unknown, lieu: string, objectif = ''): PlacementsMeta {
  const x = lirePlacements(p)
  const tous = PLACEMENTS_META.flatMap(([, l]) => l)
  if (x.mode !== 'manuels' || (objectif && !placementsLibres(objectif))) return { mode: 'advantage', choisis: [] }
  const choisis = Array.isArray(x.choisis) ? x.choisis : []
  return { mode: 'manuels', choisis: [...new Set(choisis)].filter((c): c is string => typeof c === 'string' && tous.includes(c) && compatible(lieu, c)) }
}

type Lu = { erreur: string } | { campagnes: CampagnePlan[] }

// Relit un plan venu du navigateur (ou de la base) : chaque valeur est contrôlée, rien d'inconnu ne passe.
// `strict` : le plan part en validation, il doit être complet. Sinon (brouillon), il peut rester à moitié rempli.
export function lirePlan(brut: unknown, ctx: ContextePlan, strict: boolean): Lu {
  if (!Array.isArray(brut)) return { erreur: 'Ce plan n’a pas pu être lu. Réessayez.' }
  if (brut.length > 50) return { erreur: 'Un plan compte 50 campagnes au plus.' }
  if (strict && brut.length === 0) return { erreur: 'Ajoutez au moins une campagne avant d’envoyer le plan.' }
  const campagnes: CampagnePlan[] = []
  for (const [i, valeur] of brut.entries()) {
    const o = (valeur && typeof valeur === 'object' ? valeur : {}) as Record<string, unknown>
    const n = `Campagne ${i + 1}`
    const plateforme = ctx.plateformes.find((p) => p === o.plateforme) ?? ''
    let objectif = chaine(o.objectif, 120)
    let lieu = chaine(o.lieu, 80)
    const parties = partiesObjectif(objectif)
    if (!OBJECTIFS.some((x) => x.nom === objectif) || !performancesDe(parties.campagne, lieu).includes(parties.performance)) {
      objectif = ''
      lieu = ''
    }
    const tout = ctx.niveau === 'tout'
    const mode: CampagnePlan['mode'] = tout && o.mode === 'abo' ? 'abo' : 'cbo'
    const debut = typeof o.debut === 'string' && DATE.test(o.debut) ? o.debut : ''
    const fin = typeof o.fin === 'string' && DATE.test(o.fin) ? o.fin : ''
    if (debut && fin && fin < debut) return { erreur: `${n} : la date de fin vient avant la date de début.` }

    const lien = (v: unknown, quoi: string, ou: string): string | { erreur: string } => {
      const s = chaine(v, 500)
      if (s && !LIEN_SUR.test(s)) return { erreur: `${ou} : ${quoi} doit commencer par https://.` }
      return s
    }
    const [maxAdsets, maxAds] = limiteDe(ctx.limites, plateforme)
    const brutsAdsets = tout && Array.isArray(o.adsets) ? o.adsets : []
    if (maxAdsets !== null && brutsAdsets.length > maxAdsets) return { erreur: `${n} : ${brutsAdsets.length} ad sets, la limite pour ${plateforme} est de ${maxAdsets}.` }
    if (brutsAdsets.length > 200) return { erreur: `${n} : trop d’ad sets.` }
    const adsets: AdSetPlan[] = []
    for (const [j, va] of brutsAdsets.entries()) {
      const a = (va && typeof va === 'object' ? va : {}) as Record<string, unknown>
      const na = `${n}, ad set ${j + 1}`
      const meta = plateforme === 'Meta'
      const audience = meta ? lireAudiencePlan(a.audience) : null
      const placements = meta ? lirePlacementsPlan(a.placements, lieu, objectif) : null
      if (meta && placementsLibres(objectif) && lirePlacements(a.placements).mode === 'manuels' && placements?.choisis.length === 0)
        return { erreur: `${na} : cochez au moins un placement, ou choisissez « Placements Advantage+ ».` }
      const brutsAds = Array.isArray(a.ads) ? a.ads : []
      if (maxAds !== null && brutsAds.length > maxAds) return { erreur: `${na} : ${brutsAds.length} ads, la limite pour ${plateforme} est de ${maxAds}.` }
      if (brutsAds.length > 200) return { erreur: `${na} : trop d’ads.` }
      const ads: AdPlan[] = []
      for (const [k, vx] of brutsAds.entries()) {
        const x = (vx && typeof vx === 'object' ? vx : {}) as Record<string, unknown>
        const ou = `${na}, ad ${k + 1}`
        const dest = lien(x.lien_url, 'le lien de destination', ou)
        if (typeof dest !== 'string') return dest
        const drive = lien(x.drive_url, 'le lien du créatif dans Drive', ou)
        if (typeof drive !== 'string') return drive
        ads.push({ lien_url: dest, drive_url: drive, texte: texteLong(x.texte, 2000), titre: chaine(x.titre, 255) })
      }
      const ciblage = audience ? resumeAudience(audience) : chaine(a.ciblage, 200)
      const budget = mode === 'abo' ? montant(a.budget) : 0
      if (strict) {
        if (meta && !audience?.lieux) return { erreur: `${na} : choisissez au moins un lieu à inclure.` }
        if (!meta && !ciblage) return { erreur: `${na} : écrivez son ciblage.` }
        if (mode === 'abo' && budget <= 0) return { erreur: `${na} : saisissez son budget.` }
        if (ads.length === 0) return { erreur: `${na} : ajoutez au moins un ad.` }
      }
      adsets.push({ ciblage, budget, audience, placements, ads })
    }

    // Meta sur « Tout » : la zone vient des lieux des ad sets. Sinon, elle se choisit sur la campagne.
    const zone = tout && plateforme === 'Meta' ? zoneDesAdsets(adsets) : zoneConnue(chaine(o.zone, 600))
    const destination = tout ? '' : lien(o.lien_url, 'le lien de destination', n)
    if (typeof destination !== 'string') return destination
    const drive = tout ? '' : lien(o.drive_url, 'le lien du créatif dans Drive', n)
    if (typeof drive !== 'string') return drive
    const c: CampagnePlan = { plateforme, objectif, lieu, zone, budget: mode === 'cbo' ? montant(o.budget) : 0, debut, fin, mode, lien_url: destination, drive_url: drive, adsets }
    c.budget = budgetCampagne(c)

    if (strict) {
      if (!plateforme) return { erreur: `${n} : choisissez la plateforme.` }
      if (!objectif) return { erreur: `${n} : choisissez l’objectif de campagne, le lieu de conversion et l’objectif de performance.` }
      if (tout && adsets.length === 0) return { erreur: `${n} : ajoutez au moins un ad set.` }
      if (!zone) return { erreur: `${n} : choisissez au moins un lieu à inclure.` }
      if (c.budget <= 0) return { erreur: `${n} : saisissez son budget.` }
    }
    campagnes.push(c)
  }
  const total = totalPlan(campagnes)
  if (total > ctx.budget) return { erreur: `Le total des campagnes dépasse le budget du bon de commande de ${(total - ctx.budget).toLocaleString('fr-FR').replace(/ /g, ' ')} DA.` }
  return { campagnes }
}

// Un plan lu dans la base, pour l'afficher : chaque valeur reprend son type. Le contrôle complet se fait à l'envoi et à l'acceptation.
export function typerPlan(brut: unknown): CampagnePlan[] {
  if (!Array.isArray(brut)) return []
  const date = (v: unknown) => (typeof v === 'string' && DATE.test(v) ? v : '')
  return brut.slice(0, 50).map((v) => {
    const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
    const lieu = chaine(o.lieu, 80)
    const adsets = (Array.isArray(o.adsets) ? o.adsets.slice(0, 200) : []).map((va) => {
      const a = (va && typeof va === 'object' ? va : {}) as Record<string, unknown>
      return {
        ciblage: chaine(a.ciblage, 200),
        budget: montant(a.budget),
        audience: a.audience && typeof a.audience === 'object' ? lireAudiencePlan(a.audience) : null,
        placements: a.placements && typeof a.placements === 'object' ? lirePlacementsPlan(a.placements, lieu) : null,
        ads: (Array.isArray(a.ads) ? a.ads.slice(0, 200) : []).map((vx) => {
          const x = (vx && typeof vx === 'object' ? vx : {}) as Record<string, unknown>
          return { lien_url: chaine(x.lien_url, 500), drive_url: chaine(x.drive_url, 500), texte: texteLong(x.texte, 2000), titre: chaine(x.titre, 255) }
        }),
      }
    })
    const c: CampagnePlan = {
      plateforme: chaine(o.plateforme, 40),
      objectif: chaine(o.objectif, 120),
      lieu,
      zone: chaine(o.zone, 600),
      budget: montant(o.budget),
      debut: date(o.debut),
      fin: date(o.fin),
      mode: o.mode === 'abo' ? 'abo' : 'cbo',
      lien_url: chaine(o.lien_url, 500),
      drive_url: chaine(o.drive_url, 500),
      adsets,
    }
    c.budget = budgetCampagne(c)
    return c
  })
}

// ---------- Mes corrections à la vérification ----------

// Ma version corrigée d'un plan d'agence, posée sur l'original : même nombre de campagnes, d'ad sets et d'ads,
// même plateforme, mêmes liens et créatifs. Seuls l'objectif, la zone, les dates, les budgets, le mode, les ciblages,
// le texte et le titre peuvent changer. Le résultat repasse ensuite par lirePlan.
export function poserCorrection(original: CampagnePlan[], brut: unknown): unknown[] | { erreur: string } {
  if (!Array.isArray(brut) || brut.length !== original.length) return { erreur: 'Ta correction ne correspond plus au plan reçu. Recharge la page.' }
  const objet = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
  const sortie: unknown[] = []
  for (const [i, c] of original.entries()) {
    const o = objet(brut[i])
    const adsets = Array.isArray(o.adsets) ? o.adsets : []
    if (adsets.length !== c.adsets.length) return { erreur: 'Ta correction ne correspond plus au plan reçu. Recharge la page.' }
    const sets = []
    for (const [j, a] of c.adsets.entries()) {
      const oa = objet(adsets[j])
      const ads = Array.isArray(oa.ads) ? oa.ads : []
      if (ads.length !== a.ads.length) return { erreur: 'Ta correction ne correspond plus au plan reçu. Recharge la page.' }
      sets.push({
        ciblage: oa.ciblage,
        budget: oa.budget,
        audience: oa.audience,
        placements: oa.placements,
        ads: a.ads.map((x, k) => ({ lien_url: x.lien_url, drive_url: x.drive_url, texte: objet(ads[k]).texte, titre: objet(ads[k]).titre })),
      })
    }
    sortie.push({ plateforme: c.plateforme, objectif: o.objectif, lieu: o.lieu, zone: o.zone, budget: o.budget, debut: o.debut, fin: o.fin, mode: o.mode, lien_url: c.lien_url, drive_url: c.drive_url, adsets: sets })
  }
  return sortie
}

// Ce que j'ai changé, ligne par ligne, pour l'historique du plan (en dinars, comme l'agence le lit).
export function changementsCorrection(original: CampagnePlan[], corrige: CampagnePlan[]) {
  const lignes: { quoi: string; avant: string; apres: string }[] = []
  const date = (d: string) => (d ? d.split('-').reverse().join('/') : 'À fixer')
  const dinars = (n: number) => `${n.toLocaleString('fr-FR').replace(/\s/g, ' ')} DA`
  const mode = (m: string) => (m === 'abo' ? 'ABO' : 'CBO')
  const ajoute = (quoi: string, avant: string, apres: string) => {
    if (avant !== apres) lignes.push({ quoi, avant: avant || '—', apres: apres || '—' })
  }
  original.forEach((c, i) => {
    const d = corrige[i]
    const n = `campagne ${i + 1}`
    ajoute(`Objectif de la ${n}, corrigé à la vérification`, c.objectif, d.objectif)
    ajoute(`Zone de la ${n}, corrigée à la vérification`, c.zone, d.zone)
    ajoute(`Date de début de la ${n}, corrigée à la vérification`, date(c.debut), date(d.debut))
    ajoute(`Date de fin de la ${n}, corrigée à la vérification`, date(c.fin), date(d.fin))
    ajoute(`Mode de budget de la ${n}, corrigé à la vérification`, mode(c.mode), mode(d.mode))
    ajoute(`Budget de la ${n}, corrigé à la vérification`, dinars(budgetCampagne(c)), dinars(budgetCampagne(d)))
    c.adsets.forEach((a, j) => {
      const b = d.adsets[j]
      ajoute(`Ciblage de l’ad set ${j + 1} de la ${n}, corrigé à la vérification`, a.ciblage, b.ciblage)
      if (d.mode === 'abo') ajoute(`Budget de l’ad set ${j + 1} de la ${n}, corrigé à la vérification`, dinars(c.mode === 'abo' ? a.budget : 0), dinars(b.budget))
      a.ads.forEach((x, k) => {
        const y = b.ads[k]
        ajoute(`Texte de l’ad ${k + 1}, ad set ${j + 1}, ${n}, corrigé à la vérification`, x.texte, y.texte)
        ajoute(`Titre de l’ad ${k + 1}, ad set ${j + 1}, ${n}, corrigé à la vérification`, x.titre, y.titre)
      })
    })
  })
  return lignes
}
