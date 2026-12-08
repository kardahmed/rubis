import { PAYS, WILAYAS, lireZone, partiesObjectif } from './ads'
import { aujourdhui } from './calculs'
import { appelerMeta, ErreurMeta } from './meta-api'
import { APPAREILS, EMPLACEMENTS, PLATEFORMES_META, lireAudience, lirePlacements, placementsLibres, type AudienceMeta, type PlacementsMeta } from './meta'
import { adresseFichier, lireDrive, telechargerImage, visuelDe, type FichierDrive } from './drive'
import { contenuDrive } from './google-api'

// L'envoi d'une campagne du plan à Meta : la campagne et ses ad sets y sont créés EN BROUILLON (en pause).
// Rien n'est jamais envoyé avec une date de fin, une limite de diffusion ou un paiement.
// Ce que Rubis ne sait pas encore traduire pour Meta est dit avant l'envoi, à compléter dans Meta avant de publier.

// L'objectif de campagne de Meta.
const OBJECTIFS: Record<string, string> = {
  Notoriété: 'OUTCOME_AWARENESS',
  Trafic: 'OUTCOME_TRAFFIC',
  Interactions: 'OUTCOME_ENGAGEMENT',
  Prospects: 'OUTCOME_LEADS',
  'Promotion de l’app': 'OUTCOME_APP_PROMOTION',
  Ventes: 'OUTCOME_SALES',
}

// Ce que l'ad set optimise et où mène la pub, selon l'objectif, le lieu de conversion et l'objectif de performance.
// « page » : Meta demande la page Facebook dans l'ad set. « besoin » : ce qu'il faut choisir en plus à l'envoi
// (le pixel et son évènement, le formulaire instantané, l'application, le catalogue).
export type Besoin = 'pixel' | 'formulaire' | 'app' | 'app_evenement'
export type Reglage = { optimisation: string; destination?: string; page?: boolean; besoin?: Besoin; evenement?: string }
const EVENEMENT_DE: Record<string, string> = { Prospects: 'LEAD', Ventes: 'PURCHASE', Interactions: 'CONTENT_VIEW', Trafic: 'CONTENT_VIEW', 'Promotion de l’app': 'PURCHASE' }
function reglageDe(lieu: string, performance: string, objectif = ''): Reglage | null {
  const messagerie: Record<string, string> = { WhatsApp: 'WHATSAPP', Messenger: 'MESSENGER', 'Instagram Direct': 'INSTAGRAM_DIRECT' }
  if (performance === 'Conversations WhatsApp' && lieu === 'WhatsApp') return { optimisation: 'CONVERSATIONS', destination: 'WHATSAPP', page: true }
  if (performance === 'Conversations Messenger' && lieu === 'Messenger') return { optimisation: 'CONVERSATIONS', destination: 'MESSENGER', page: true }
  if (performance === 'Conversations Instagram' && lieu === 'Instagram Direct') return { optimisation: 'CONVERSATIONS', destination: 'INSTAGRAM_DIRECT', page: true }
  if (performance === 'Clics sur un lien' && messagerie[lieu]) return { optimisation: 'LINK_CLICKS', destination: messagerie[lieu], page: true }
  if (performance === 'Appels' && lieu === 'Appels') return { optimisation: 'QUALITY_CALL', destination: 'PHONE_CALL', page: true }
  if (performance === 'Visites du profil' && lieu === 'Instagram ou Facebook') return { optimisation: 'VISIT_INSTAGRAM_PROFILE', destination: 'INSTAGRAM_PROFILE', page: true }
  if (lieu === 'Sur votre publicité') {
    const sur: Record<string, Reglage> = {
      Couverture: { optimisation: 'REACH' },
      Impressions: { optimisation: 'IMPRESSIONS' },
      'Mémorisation publicitaire': { optimisation: 'AD_RECALL_LIFT' },
      'Vues ThruPlay': { optimisation: 'THRUPLAY' },
      'Vues de 2 s': { optimisation: 'TWO_SECOND_CONTINUOUS_VIDEO_VIEWS' },
      'Interactions avec la publication': { optimisation: 'POST_ENGAGEMENT', destination: 'ON_POST', page: true },
    }
    return sur[performance] ?? null
  }
  // Formulaire instantané : le formulaire de la page est choisi à l'envoi.
  if (lieu === 'Formulaires instantanés') {
    if (performance === 'Prospects') return { optimisation: 'LEAD_GENERATION', destination: 'ON_AD', page: true, besoin: 'formulaire' }
    if (performance === 'Prospects de conversion') return { optimisation: 'QUALITY_LEAD', destination: 'ON_AD', page: true, besoin: 'formulaire' }
    return null
  }
  if (lieu === 'Site Web') {
    const site: Record<string, Reglage> = {
      'Clics sur un lien': { optimisation: 'LINK_CLICKS', destination: 'WEBSITE' },
      'Vues de la page de destination': { optimisation: 'LANDING_PAGE_VIEWS', destination: 'WEBSITE' },
      Impressions: { optimisation: 'IMPRESSIONS', destination: 'WEBSITE' },
      'Couverture unique quotidienne': { optimisation: 'REACH', destination: 'WEBSITE' },
      // Le pixel du site et son évènement sont choisis à l'envoi.
      Conversions: { optimisation: 'OFFSITE_CONVERSIONS', destination: 'WEBSITE', besoin: 'pixel', evenement: EVENEMENT_DE[objectif] ?? 'LEAD' },
      'Valeur des conversions': { optimisation: 'VALUE', destination: 'WEBSITE', besoin: 'pixel', evenement: 'PURCHASE' },
    }
    return site[performance] ?? null
  }
  if (lieu === 'Application') {
    if (performance === 'Installations') return { optimisation: 'APP_INSTALLS', destination: 'APP', besoin: 'app' }
    if (performance === 'Évènements d’application') return { optimisation: 'OFFSITE_CONVERSIONS', destination: 'APP', besoin: 'app_evenement', evenement: EVENEMENT_DE[objectif] ?? 'PURCHASE' }
    if (performance === 'Valeur des conversions') return { optimisation: 'VALUE', destination: 'APP', besoin: 'app_evenement', evenement: 'PURCHASE' }
    if (objectif === 'Trafic' && (performance === 'Clics sur un lien' || performance === 'Vues de la page de destination')) return { optimisation: 'LINK_CLICKS', destination: 'APP', besoin: 'app' }
    return null
  }
  return null
}

// Ce qui se choisit à l'envoi selon l'objectif (pixel, formulaire, application, catalogue) et la stratégie d'enchère.
export type ObjetPromu = { pixel?: string; evenement?: string; formulaire?: string; app?: string; magasin?: string; catalogue?: string; ensemble?: string }
export type Enchere = { strategie?: 'LOWEST_COST_WITHOUT_CAP' | 'COST_CAP' | 'LOWEST_COST_WITH_BID_CAP' | 'LOWEST_COST_WITH_MIN_ROAS'; montant?: number; roas?: number }
export const STRATEGIES: [Enchere['strategie'], string, string][] = [
  ['LOWEST_COST_WITHOUT_CAP', 'Volume le plus élevé', 'Meta dépense tout le budget au meilleur coût, sans plafond.'],
  ['COST_CAP', 'Objectif de coût par résultat', 'Meta vise ce coût moyen par résultat.'],
  ['LOWEST_COST_WITH_BID_CAP', 'Plafond d’enchère', 'Meta n’enchérit jamais au-dessus de ce montant.'],
  ['LOWEST_COST_WITH_MIN_ROAS', 'ROAS minimum', 'Pour la valeur des conversions : Meta vise ce retour minimum.'],
]
export const EVENEMENTS: [string, string][] = [
  ['LEAD', 'Prospect'],
  ['COMPLETE_REGISTRATION', 'Inscription terminée'],
  ['CONTACT', 'Contact'],
  ['SUBMIT_APPLICATION', 'Envoi de candidature'],
  ['SCHEDULE', 'Rendez-vous'],
  ['PURCHASE', 'Achat'],
  ['ADD_TO_CART', 'Ajout au panier'],
  ['INITIATED_CHECKOUT', 'Paiement commencé'],
  ['ADD_PAYMENT_INFO', 'Infos de paiement ajoutées'],
  ['CONTENT_VIEW', 'Vue de contenu'],
  ['SEARCH', 'Recherche'],
  ['SUBSCRIBE', 'Abonnement'],
  ['START_TRIAL', 'Essai commencé'],
]
export { CTAS } from './meta'

// L'objet promu de l'ad set : la page, le pixel et son évènement, l'application, ou le catalogue.
export function objetPromu(r: Reglage, page: string, o: ObjetPromu): Record<string, string> | null {
  if (o.ensemble) return { product_set_id: o.ensemble, ...(o.pixel ? { pixel_id: o.pixel, custom_event_type: o.evenement || 'PURCHASE' } : {}) }
  if (r.besoin === 'pixel') return { pixel_id: o.pixel ?? '', custom_event_type: o.evenement || r.evenement || 'LEAD' }
  if (r.besoin === 'app') return { application_id: o.app ?? '', object_store_url: o.magasin ?? '' }
  if (r.besoin === 'app_evenement') return { application_id: o.app ?? '', object_store_url: o.magasin ?? '', custom_event_type: o.evenement || r.evenement || 'PURCHASE' }
  if (r.page || r.besoin === 'formulaire') return { page_id: page }
  return null
}
// Ce qui manque au choix de l'envoi pour ce réglage : vide si tout est là.
export function manqueObjet(r: Reglage | null, o: ObjetPromu): string | null {
  if (!r) return null
  if (r.besoin === 'pixel' && !o.pixel) return 'Choisis le pixel du site et l’évènement à optimiser.'
  if (r.besoin === 'formulaire' && !o.formulaire) return 'Choisis le formulaire instantané de la page.'
  if ((r.besoin === 'app' || r.besoin === 'app_evenement') && (!o.app || !o.magasin)) return 'Donne l’identifiant de l’application et son adresse dans le magasin (Google Play ou App Store).'
  if (o.catalogue && !o.ensemble) return 'Donne l’ensemble de produits du catalogue.'
  return null
}

// Les devises que Meta compte sans centimes : un montant s'y écrit tel quel.
const SANS_CENTIMES = ['VND', 'JPY', 'KRW', 'CLP', 'COP', 'CRC', 'HUF', 'ISK', 'IDR', 'PYG', 'TWD']
export const versUnitesMeta = (montant: number, devise: string) => Math.round(montant * (SANS_CENTIMES.includes(devise) ? 1 : 100))

export const CODES_PAYS: Record<string, string> = {
  Algérie: 'DZ', France: 'FR', Tunisie: 'TN', Maroc: 'MA', Libye: 'LY', Mauritanie: 'MR', Égypte: 'EG', Belgique: 'BE', Suisse: 'CH', Espagne: 'ES',
  Italie: 'IT', Allemagne: 'DE', 'Royaume-Uni': 'GB', Canada: 'CA', 'États-Unis': 'US', 'Émirats arabes unis': 'AE', 'Arabie saoudite': 'SA', Qatar: 'QA', Turquie: 'TR',
}
const LOCALES: Record<string, string> = { Arabe: 'Arabic', Français: 'French', Anglais: 'English', Espagnol: 'Spanish', Italien: 'Italian', Allemand: 'German', Turc: 'Turkish' }

// Ce qui sera envoyé, prêt à vérifier avant la création.
export type AdSetPrepare = {
  id: string
  nom: string
  reglage: Reglage
  ciblage: Record<string, unknown>
  placements: Record<string, unknown>
  resume: string[]
  aCompleter: string[]
}
export type Preparation = { objectif: string; reglage: Reglage | null; adsets: AdSetPrepare[]; bloquants: string[]; aCompleter: string[] }

type Cherche = { key?: string; id?: string; name: string; type?: string; country_code?: string }

// Les lieux, langues et centres d'intérêt se cherchent chez Meta : on ne garde que ce qui y est trouvé exactement.
// Les recherches de ciblage (lieux, intérêts) changent rarement : gardées 6 heures en mémoire, la page d'envoi s'ouvre vite.
const recherches = new Map<string, { r: Cherche[]; le: number }>()
async function chercher(jeton: string, params: Record<string, string>): Promise<Cherche[]> {
  const cle = JSON.stringify(params)
  const garde = recherches.get(cle)
  if (garde && Date.now() - garde.le < 6 * 3600_000) return garde.r
  try {
    const r = await appelerMeta<{ data?: Cherche[] }>('search', params, { jeton, attente: 15_000 })
    const lus = r.data ?? []
    if (recherches.size > 2000) recherches.clear()
    recherches.set(cle, { r: lus, le: Date.now() })
    return lus
  } catch {
    return []
  }
}
const pareil = (a: string, b: string) => a.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim() === b.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

async function lieux(jeton: string, zone: string, resume: string[], aCompleter: string[]) {
  const { inclus, exclus } = lireZone(zone)
  const traduire = async (noms: string[]) => {
    const pays: string[] = []
    const regions: { key: string }[] = []
    for (const nom of noms) {
      if (nom === 'Toute l’Algérie') {
        pays.push('DZ')
        continue
      }
      if (CODES_PAYS[nom]) {
        pays.push(CODES_PAYS[nom])
        continue
      }
      if ((WILAYAS as readonly string[]).includes(nom)) {
        const trouves = await chercher(jeton, { type: 'adgeolocation', q: nom, location_types: JSON.stringify(['region']), country_code: 'DZ', limit: '10' })
        const candidates = trouves.filter((t) => t.type === 'region' && t.country_code === 'DZ')
        const court = (x: string) => x.replace(/ (Province|Wilaya)$/i, '').replace(/^Wilaya (de |d’|d')?/i, '')
        // Le nom exact d'abord ; sinon une seule région dont le nom commence pareil (« Blida » pour « Blida Province »).
        const debutPareil = candidates.filter((t) => court(t.name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().startsWith(nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()))
        const r = candidates.find((t) => pareil(t.name, nom) || pareil(court(t.name), nom)) ?? (debutPareil.length === 1 ? debutPareil[0] : undefined)
        if (r?.key) regions.push({ key: r.key })
        else aCompleter.push(`Lieu « ${nom} » : pas trouvé chez Meta, à ajouter dans Meta`)
        continue
      }
      if ((PAYS as readonly string[]).includes(nom)) aCompleter.push(`Pays « ${nom} » : à ajouter dans Meta`)
      else aCompleter.push(`Lieu « ${nom} » : à ajouter dans Meta`)
    }
    return { pays, regions }
  }
  const dans = await traduire(inclus.length ? inclus : ['Toute l’Algérie'])
  const hors = await traduire(exclus)
  const geo: Record<string, unknown> = {}
  if (dans.pays.length) geo.countries = [...new Set(dans.pays)]
  if (dans.regions.length) geo.regions = dans.regions
  // Une wilaya dans un pays déjà ciblé en entier : Meta refuse les deux à la fois, la wilaya suffit.
  if (dans.regions.length && geo.countries) geo.countries = (geo.countries as string[]).filter((c) => c !== 'DZ')
  if (!(geo.countries as string[] | undefined)?.length) delete geo.countries
  const sauf: Record<string, unknown> = {}
  if (hors.regions.length) sauf.regions = hors.regions
  if (hors.pays.length) sauf.countries = hors.pays
  resume.push(`Lieux : ${zone || 'Toute l’Algérie'}`)
  return { geo, sauf }
}

async function ciblageDe(jeton: string, a: AudienceMeta, zone: string, resume: string[], aCompleter: string[], audiences: Map<string, string>) {
  const { geo, sauf } = await lieux(jeton, zone, resume, aCompleter)
  const c: Record<string, unknown> = { geo_locations: geo }
  if (Object.keys(sauf).length) c.excluded_geo_locations = sauf
  c.age_min = Math.max(18, a.advantage ? a.age_min : a.age_de)
  if (!a.advantage && a.age_a < 65) c.age_max = a.age_a
  if (a.genre === 'hommes') c.genders = [1]
  if (a.genre === 'femmes') c.genders = [2]
  resume.push(`Âge : ${c.age_min} à ${c.age_max ?? '65+'} ans${a.genre === 'tous' ? '' : a.genre === 'hommes' ? ', hommes' : ', femmes'}`)
  if (a.langues.length) {
    const cles: number[] = []
    for (const l of a.langues) {
      const t = (await chercher(jeton, { type: 'adlocale', q: LOCALES[l] ?? l })).find((x) => pareil(x.name.replace(/ \(.*\)$/, ''), LOCALES[l] ?? l))
      if (t?.key !== undefined) cles.push(Number(t.key))
      else aCompleter.push(`Langue « ${l} » : à ajouter dans Meta`)
    }
    if (cles.length) c.locales = cles
    resume.push(`Langues : ${a.langues.join(', ')}`)
  }
  if (a.interets.length) {
    const interets: { id: string; name: string }[] = []
    for (const nom of a.interets) {
      const t = (await chercher(jeton, { type: 'adinterest', q: nom, locale: 'fr_FR', limit: '10' })).find((x) => pareil(x.name, nom))
      const id = t?.id ?? t?.key
      if (t && id) interets.push({ id, name: t.name })
      else aCompleter.push(`Centre d’intérêt « ${nom} » : pas trouvé tel quel chez Meta, à choisir dans Meta`)
    }
    if (interets.length) c.flexible_spec = [{ interests: interets }]
    resume.push(`Intérêts : ${a.interets.join(', ')}`)
  }
  // Les audiences personnalisées et similaires, par leur identifiant sur ce compte, et seulement celles de ce client.
  const ids = (noms: string[], quoi: string) => {
    const trouves: { id: string }[] = []
    for (const nom of noms) {
      const id = audiences.get(nom)
      if (id) trouves.push({ id })
      else aCompleter.push(`${quoi} « ${nom} » : pas sur ce compte pub ou pas rattachée à ce client, à choisir dans Meta`)
    }
    return trouves
  }
  const incluses = ids(a.audiences, 'Audience')
  const exclues = ids(a.exclues, 'Audience exclue')
  if (incluses.length) c.custom_audiences = incluses
  if (exclues.length) c.excluded_custom_audiences = exclues
  if (a.audiences.length) resume.push(`Audiences : ${a.audiences.join(', ')}`)
  if (a.exclues.length) resume.push(`Sans : ${a.exclues.join(', ')}`)
  // Audience Advantage+ : Meta peut aller au-delà des suggestions, jamais au-delà des contrôles (lieux, âge minimum, langues).
  c.targeting_automation = { advantage_audience: a.advantage ? 1 : 0 }
  resume.push(a.advantage ? 'Audience Advantage+' : 'Audience stricte')
  return c
}

// Les placements manuels que Rubis sait écrire pour Meta ; les autres restent à cocher dans Meta.
function placementsDe(p: PlacementsMeta, objectif: string, resume: string[], aCompleter: string[]) {
  if (p.mode !== 'manuels') {
    resume.push('Placements Advantage+')
    return {}
  }
  // Meta n'accepte plus de placements manuels sur l'ad set pour cet objectif : Advantage+, sans rien envoyer d'autre.
  if (!placementsLibres(objectif)) {
    resume.push('Placements Advantage+ (Meta les impose pour cet objectif)')
    return {}
  }
  // Chaque emplacement coché donne sa plateforme et sa position, comme le gestionnaire de pubs les envoie.
  const API: Record<string, string> = { Facebook: 'facebook', Instagram: 'instagram', 'Audience Network': 'audience_network', Messenger: 'messenger', Threads: 'threads', WhatsApp: 'whatsapp' }
  const CHAMP: Record<string, string> = { Facebook: 'facebook_positions', Instagram: 'instagram_positions', 'Audience Network': 'audience_network_positions', Messenger: 'messenger_positions', Threads: 'threads_positions', WhatsApp: 'whatsapp_positions' }
  const plateformes = new Set(p.choisis.filter((x) => PLATEFORMES_META.includes(x)))
  const positions: Record<string, Set<string>> = {}
  for (const e of EMPLACEMENTS) {
    if (!p.choisis.includes(e.nom) || !plateformes.has(e.plateforme)) continue
    ;(positions[CHAMP[e.plateforme]] ??= new Set()).add(e.position)
  }
  const appareils = APPAREILS.filter((x) => p.choisis.includes(x)).map((x) => (x === 'Mobile' ? 'mobile' : 'desktop'))
  // Un emplacement que Meta a retiré (Explorer Instagram, déc. 2026) n'est ni envoyé ni affiché.
  const connus = new Set([...PLATEFORMES_META, ...EMPLACEMENTS.map((e) => e.nom)])
  resume.push(`Placements manuels : ${p.choisis.filter((x) => connus.has(x)).join(', ')}${appareils.length === 1 ? (appareils[0] === 'mobile' ? ', mobile seulement' : ', ordinateur seulement') : ''}`)
  // Une plateforme cochée sans aucun de ses emplacements : Meta la refuserait, elle n'est pas envoyée.
  const envoyees = [...plateformes].filter((x) => positions[CHAMP[x]]?.size)
  const sortie: Record<string, unknown> = { publisher_platforms: envoyees.map((x) => API[x]) }
  for (const [champ, set] of Object.entries(positions)) sortie[champ] = [...set]
  if (appareils.length === 1) sortie.device_platforms = appareils
  return sortie
}

type CampagneAEnvoyer = {
  nom: string
  objectif: string
  lieu?: string
  zone: string
  adsets: { id: string; ordre: number; audience?: unknown; placements?: unknown }[]
}

// Tout ce qui sera envoyé, sans rien créer : la page de confirmation le montre avant l'envoi.
export async function preparerEnvoi(jeton: string, c: CampagneAEnvoyer, audiences: Map<string, string> = new Map()): Promise<Preparation> {
  const { campagne: objectifCampagne, performance } = partiesObjectif(c.objectif)
  const objectif = OBJECTIFS[objectifCampagne] ?? ''
  const reglage = reglageDe(c.lieu ?? '', performance, objectifCampagne)
  const bloquants: string[] = []
  if (!objectif) bloquants.push(`L’objectif « ${objectifCampagne} » ne s’envoie pas encore à Meta.`)
  if (!reglage) bloquants.push(`« ${performance} » vers « ${c.lieu || 'sans lieu de conversion'} » ne s’envoie pas encore à Meta : crée cette campagne dans Meta, puis rattache-la.`)
  if (c.adsets.length === 0) bloquants.push('La campagne n’a aucun ad set.')
  const adsets: AdSetPrepare[] = []
  if (reglage) {
    for (const s of [...c.adsets].sort((a, b) => a.ordre - b.ordre)) {
      const resume: string[] = []
      const aCompleter: string[] = []
      const audience = lireAudience(s.audience, c.zone)
      const ciblage = await ciblageDe(jeton, audience, audience.lieux || c.zone, resume, aCompleter, audiences)
      const placements = placementsDe(lirePlacements(s.placements), c.objectif, resume, aCompleter)
      adsets.push({ id: s.id, nom: `${c.nom}_AS${s.ordre}`, reglage, ciblage, placements, resume, aCompleter })
    }
  }
  return { objectif, reglage, adsets, bloquants, aCompleter: [...new Set(adsets.flatMap((s) => s.aCompleter))] }
}

export type Choix = {
  compte: string
  devise: string
  page: string
  categorie: string
  mode: 'cbo' | 'abo'
  // Budget par jour, dans la devise du compte : celui de la campagne (CBO) ou celui de chaque ad set (ABO).
  budgetCampagne: number
  budgetsAdSets: Record<string, number>
  debut: string | null
  objet?: ObjetPromu
  enchere?: Enchere
}

// Crée la campagne puis ses ad sets, en pause. Rend ce qui a été créé, et l'erreur de Meta s'il y en a une :
// une campagne créée reste créée (en brouillon), même si un ad set échoue.
export async function envoyerCampagne(jeton: string, nom: string, p: Preparation, choix: Choix) {
  if (!p.reglage || !p.objectif || p.bloquants.length) throw new ErreurMeta('Cette campagne ne peut pas être envoyée.', 0, 0, 'autre')
  const campagne = await appelerMeta<{ id: string }>(
    `act_${choix.compte}/campaigns`,
    {
      name: nom,
      objective: p.objectif,
      status: 'PAUSED',
      buying_type: 'AUCTION',
      special_ad_categories: JSON.stringify(choix.categorie ? [choix.categorie] : []),
      ...(choix.categorie ? { special_ad_category_country: JSON.stringify(['DZ']) } : {}),
      ...(choix.mode === 'cbo'
        ? { daily_budget: versUnitesMeta(choix.budgetCampagne, choix.devise), bid_strategy: choix.enchere?.strategie || 'LOWEST_COST_WITHOUT_CAP' }
        : { is_adset_budget_sharing_enabled: false }),
      // Ventes avec catalogue : la campagne porte le catalogue.
      ...(choix.objet?.catalogue ? { promoted_object: JSON.stringify({ product_catalog_id: choix.objet.catalogue }) } : {}),
    },
    { jeton, methode: 'POST' },
  )
  const r = await creerAdSets(jeton, campagne.id, p.adsets, choix)
  // Aucun ad set accepté : la campagne vide est retirée de Meta tout de suite, pour ne jamais laisser une coquille.
  if (r.erreur && r.adsets.length === 0) {
    await appelerMeta(campagne.id, { status: 'DELETED' }, { jeton, methode: 'POST' }).catch(() => null)
    throw r.erreur
  }
  return { campagne: campagne.id, ...r }
}

// Les ad sets d'une campagne déjà sur Meta : ceux de l'envoi, ou ceux que Meta avait refusés (« seulement » : leurs identifiants Rubis).
export async function creerAdSets(jeton: string, campagne: string, adsets: Preparation['adsets'], choix: Choix, seulement?: string[]) {
  const crees: { id: string; meta: string }[] = []
  // Jamais de date de fin : la diffusion commence au jour prévu (ou tout de suite), et c'est toi qui l'arrêtes.
  const debut = choix.debut && choix.debut > aujourdhui() ? new Date(`${choix.debut}T00:00:00+01:00`).toISOString() : undefined
  try {
    for (const s of adsets) {
      if (seulement && !seulement.includes(s.id)) continue
      const r = await appelerMeta<{ id: string }>(
        `act_${choix.compte}/adsets`,
        {
          name: s.nom,
          campaign_id: campagne,
          status: 'PAUSED',
          billing_event: 'IMPRESSIONS',
          optimization_goal: s.reglage.optimisation,
          ...(s.reglage.destination ? { destination_type: s.reglage.destination } : {}),
          ...(objetPromu(s.reglage, choix.page, choix.objet ?? {}) ? { promoted_object: JSON.stringify(objetPromu(s.reglage, choix.page, choix.objet ?? {})) } : {}),
          targeting: JSON.stringify({ ...s.ciblage, ...s.placements }),
          ...(debut ? { start_time: debut } : {}),
          ...(choix.mode === 'abo' ? { daily_budget: versUnitesMeta(choix.budgetsAdSets[s.id] ?? 0, choix.devise), bid_strategy: choix.enchere?.strategie || 'LOWEST_COST_WITHOUT_CAP' } : {}),
          // Un objectif de coût ou un plafond se donne sur chaque ad set ; un ROAS minimum aussi (en dix-millièmes).
          ...((choix.enchere?.strategie === 'COST_CAP' || choix.enchere?.strategie === 'LOWEST_COST_WITH_BID_CAP') && choix.enchere.montant ? { bid_amount: versUnitesMeta(choix.enchere.montant, choix.devise) } : {}),
          ...(choix.enchere?.strategie === 'LOWEST_COST_WITH_MIN_ROAS' && choix.enchere.roas ? { bid_constraints: JSON.stringify({ roas_average_floor: Math.round(choix.enchere.roas * 10000) }) } : {}),
        },
        { jeton, methode: 'POST' },
      )
      crees.push({ id: s.id, meta: r.id })
    }
    return { adsets: crees, erreur: null as ErreurMeta | null }
  } catch (e) {
    return { adsets: crees, erreur: e instanceof ErreurMeta ? e : new ErreurMeta('Meta ne répond pas', 0, 0, 'autre') }
  }
}

// ---------- Publier : la campagne, ses ad sets et ses pubs passent en diffusion ----------

export type ObjetMeta = { id: string; name: string; status: string; effective_status: string; adset_id?: string }
export type EtatSurMeta = { campagne: ObjetMeta; adsets: ObjetMeta[]; ads: ObjetMeta[] }

// L'état réel sur Meta, lu à l'instant : rien n'est pris dans la lecture de l'heure.
export async function lireEtatSurMeta(jeton: string, campagne: string): Promise<EtatSurMeta> {
  const champs = 'id,name,status,effective_status'
  const r = await appelerMeta<ObjetMeta & { adsets?: { data?: ObjetMeta[] }; ads?: { data?: ObjetMeta[] } }>(
    campagne,
    { fields: `${champs},adsets.limit(200){${champs}},ads.limit(500){${champs},adset_id}` },
    { jeton },
  )
  const { adsets, ads, ...c } = r
  return { campagne: c, adsets: adsets?.data ?? [], ads: ads?.data ?? [] }
}

// Ce qui empêche de publier, et ce qui sera allumé. Une pub refusée, archivée ou supprimée n'est jamais rallumée.
const ETEINTS = ['ARCHIVED', 'DELETED']
export function verifierPublication(e: EtatSurMeta) {
  const bloquants: string[] = []
  const adsets = e.adsets.filter((s) => !ETEINTS.includes(s.status))
  const ads = e.ads.filter((a) => !ETEINTS.includes(a.status))
  if (ETEINTS.includes(e.campagne.status)) bloquants.push('La campagne est archivée ou supprimée sur Meta.')
  if (adsets.length === 0) bloquants.push('La campagne n’a aucun ad set sur Meta.')
  for (const s of adsets) if (!ads.some((a) => a.adset_id === s.id)) bloquants.push(`L’ad set « ${s.name} » n’a aucune pub : crée ses pubs depuis Rubis ou ajoute-les dans Meta.`)
  const refusees = ads.filter((a) => a.effective_status === 'DISAPPROVED')
  for (const a of refusees) bloquants.push(`La pub « ${a.name} » est refusée par Meta : corrige-la dans Meta.`)
  return {
    bloquants,
    adsets: adsets.filter((s) => s.status === 'PAUSED'),
    ads: ads.filter((a) => a.status === 'PAUSED' && a.effective_status !== 'DISAPPROVED'),
    campagne: e.campagne.status === 'PAUSED',
  }
}

// Allume les pubs, puis les ad sets, puis la campagne en dernier : rien ne diffuse avant que tout soit prêt.
// Rend ce qui a été allumé, et l'erreur de Meta s'il y en a une (ce qui est allumé reste allumé, la campagne reste éteinte).
export async function publierSurMeta(jeton: string, campagne: string, a: ReturnType<typeof verifierPublication>) {
  const allumes: string[] = []
  try {
    for (const x of [...a.ads, ...a.adsets]) {
      await appelerMeta(x.id, { status: 'ACTIVE' }, { jeton, methode: 'POST' })
      allumes.push(x.id)
    }
    if (a.campagne) await appelerMeta(campagne, { status: 'ACTIVE' }, { jeton, methode: 'POST' })
    return { allumes, erreur: null as ErreurMeta | null }
  } catch (e) {
    return { allumes, erreur: e instanceof ErreurMeta ? e : new ErreurMeta('Meta ne répond pas', 0, 0, 'autre') }
  }
}

// ---------- Les pubs : le créatif de Drive, le texte et le titre de l'ad, créés en pause ----------

export type AdAEnvoyer = {
  id: string
  nom: string
  adsetMeta: string | null
  texte: string
  titre: string
  lien_type: string
  lien_url: string
  // Le lien de destination avec ses UTM (site web seulement).
  lien_final: string
  drive_url: string
  meta_media?: import('./types').MediaMeta | null
  creatif: string
  // Le bouton d'action choisi (vide : selon la destination) et le format (carrousel : toutes les images du dossier).
  cta?: string
  format?: string
}

// Ce qui manque à un ad pour devenir une pub sur Meta, avant même d'ouvrir Drive.
export function manqueAd(ad: AdAEnvoyer, destination: string | undefined, objet: ObjetPromu = {}): string | null {
  if (!ad.adsetMeta) return 'Son ad set n’est pas encore sur Meta.'
  // Une pub de catalogue montre les produits du catalogue : pas de fichier à fournir.
  if (objet.ensemble) return !ad.texte ? 'Il n’a pas de texte : écris-le sur l’ad.' : !ad.lien_final ? 'La pub mène au site : donne l’adresse du site sur l’ad.' : null
  if (ad.creatif !== 'valide') return 'Son créatif n’est pas validé.'
  if (!ad.drive_url && !ad.meta_media) return 'Il n’a pas de créatif : ajoute un fichier, un lien Drive ou un média de Meta.'
  const existante = ad.meta_media?.genre === 'publication' || ad.meta_media?.genre === 'instagram'
  if (!ad.texte && !existante) return 'Il n’a pas de texte : écris-le sur l’ad.'
  if (destination === 'PHONE_CALL' && ad.lien_type !== 'appel') return 'C’est une pub d’appel : choisis « Appel » sur l’ad et donne le numéro.'
  if (destination === 'WEBSITE' && !ad.lien_final) return 'La pub mène au site : donne l’adresse du site sur l’ad.'
  if (destination === 'ON_AD' && !objet.formulaire) return 'Choisis le formulaire instantané à l’envoi.'
  if (destination === 'APP' && !objet.magasin) return 'Donne l’adresse de l’application dans le magasin à l’envoi.'
  if (destination === 'INSTAGRAM_PROFILE') return 'Les pubs vers le profil Instagram ne se créent pas encore depuis Rubis : ajoute-la dans Meta.'
  if (destination === 'INSTAGRAM_DIRECT') return 'Les pubs vers Instagram Direct ne se créent pas encore depuis Rubis : ajoute-la dans Meta.'
  return null
}

// L'appel à l'action et le lien de la pub, selon l'endroit où elle mène.
function actionDe(ad: AdAEnvoyer, destination: string | undefined, page: string, objet: ObjetPromu = {}): { lien: string; cta: { type: string; value: Record<string, string> } } | null {
  const type = (defaut: string) => ad.cta || defaut
  if (destination === 'ON_AD' && objet.formulaire) return { lien: 'http://fb.me/', cta: { type: type('SIGN_UP'), value: { lead_gen_form_id: objet.formulaire } } }
  if (destination === 'APP' && objet.magasin) return { lien: objet.magasin, cta: { type: type('INSTALL_MOBILE_APP'), value: { link: objet.magasin } } }
  if (destination === 'WHATSAPP') return { lien: 'https://api.whatsapp.com/send', cta: { type: 'WHATSAPP_MESSAGE', value: { app_destination: 'WHATSAPP' } } }
  if (destination === 'MESSENGER') return { lien: 'https://fb.com/messenger_doc/', cta: { type: 'MESSAGE_PAGE', value: { app_destination: 'MESSENGER' } } }
  if (destination === 'PHONE_CALL') return { lien: `https://www.facebook.com/${page}`, cta: { type: 'CALL_NOW', value: { link: `tel:${ad.lien_url}` } } }
  if (ad.lien_final) return { lien: ad.lien_final, cta: { type: type('LEARN_MORE'), value: { link: ad.lien_final } } }
  return null
}

async function envoyerImage(jeton: string, compte: string, f: FichierDrive, proprio: string | null): Promise<string> {
  const octets = await telechargerImage(f, proprio)
  const r = await appelerMeta<{ images?: Record<string, { hash?: string }> }>(`act_${compte}/adimages`, { bytes: octets.toString('base64'), name: f.nom }, { jeton, methode: 'POST', corps: true, attente: 120000 })
  const hash = Object.values(r.images ?? {})[0]?.hash
  if (!hash) throw new ErreurMeta('Meta n’a pas gardé l’image.', 0, 0, 'autre')
  return hash
}

// Les vidéos déjà envoyées à Meta (fichier Drive → vidéo Meta) : un nouvel essai attend la même vidéo au lieu de la renvoyer.
const videosEnvoyees = new Map<string, string>()

// Une vidéo privée de mon Drive part chez Meta par morceaux, lus un à un dans Drive : rien n'est rendu public.
async function envoyerVideoParMorceaux(jeton: string, compte: string, f: FichierDrive, proprio: string): Promise<string> {
  const taille = f.taille ?? 0
  if (!taille) throw new Error('La taille de la vidéo est inconnue : retéléverse-la.')
  const debut = await appelerMeta<{ upload_session_id: string; video_id: string; start_offset: string; end_offset: string }>(
    `act_${compte}/advideos`,
    { upload_phase: 'start', file_size: taille },
    { jeton, methode: 'POST', corps: true, video: true, attente: 60000 },
  )
  let de = Number(debut.start_offset)
  let a = Number(debut.end_offset)
  for (let tour = 0; de < taille && tour < 2000; tour++) {
    const r = await contenuDrive(proprio, f.id, `bytes=${de}-${a - 1}`, 300000)
    if (!r.ok) throw new Error('La vidéo ne se lit pas dans Drive.')
    const morceau = new Blob([await r.arrayBuffer()])
    const formulaire = new FormData()
    formulaire.set('upload_phase', 'transfer')
    formulaire.set('upload_session_id', debut.upload_session_id)
    formulaire.set('start_offset', String(de))
    formulaire.set('video_file_chunk', morceau, f.nom)
    const suite = await appelerMeta<{ start_offset: string; end_offset: string }>(`act_${compte}/advideos`, {}, { jeton, methode: 'POST', formulaire, video: true, attente: 300000 })
    de = Number(suite.start_offset)
    a = Number(suite.end_offset)
  }
  await appelerMeta(`act_${compte}/advideos`, { upload_phase: 'finish', upload_session_id: debut.upload_session_id, title: f.nom }, { jeton, methode: 'POST', corps: true, video: true, attente: 120000 })
  return debut.video_id
}

// Meta prépare la vidéo reçue : on attend qu'elle soit prête (une minute au plus).
async function envoyerVideo(jeton: string, compte: string, f: FichierDrive, proprio: string | null): Promise<{ video: string; pret: boolean }> {
  const cle = `${compte}:${f.id}`
  let id = videosEnvoyees.get(cle)
  if (!id) {
    id = f.prive && proprio ? await envoyerVideoParMorceaux(jeton, compte, f, proprio) : (await appelerMeta<{ id: string }>(`act_${compte}/advideos`, { file_url: adresseFichier(f.id), name: f.nom }, { jeton, methode: 'POST', corps: true, attente: 120000 })).id
    videosEnvoyees.set(cle, id)
  }
  for (let i = 0; i < 12; i++) {
    const v = await appelerMeta<{ status?: { video_status?: string } }>(id, { fields: 'status' }, { jeton })
    if (v.status?.video_status === 'ready') return { video: id, pret: true }
    if (v.status?.video_status === 'error') {
      videosEnvoyees.delete(cle)
      throw new ErreurMeta(f.prive ? 'Meta n’a pas pu lire la vidéo : vérifie qu’elle se lit bien, puis réessaie.' : 'Meta n’a pas pu lire la vidéo : vérifie qu’elle est partagée avec « Tout le monde avec le lien ».', 0, 0, 'autre')
    }
    await new Promise((ok) => setTimeout(ok, 5000))
  }
  return { video: id, pret: false }
}

async function apercuVideo(jeton: string, video: string): Promise<string | null> {
  const v = await appelerMeta<{ thumbnails?: { data?: { uri: string; is_preferred?: boolean }[] } }>(video, { fields: 'thumbnails' }, { jeton })
  const liste = v.thumbnails?.data ?? []
  return (liste.find((t) => t.is_preferred) ?? liste[0])?.uri ?? null
}

export type PubCreee = { ad: string; meta: string }
export type PubRatee = { ad: string; nom: string; raison: string }

// Crée les pubs en pause, une par ad du plan : le visuel, puis le créatif, puis la pub. Un ad qui échoue n'arrête pas les autres.
// « proprio » : le compte dont le Drive connecté sert à lire les créatifs (moi).
// Le créatif d'un ad dont le visuel vient de Meta : une image ou une vidéo du compte, ou une publication existante.
async function creatifDepuisMeta(jeton: string, compte: string, page: string, destination: string | undefined, ad: AdAEnvoyer, objet: ObjetPromu = {}): Promise<string> {
  const m = ad.meta_media!
  const action = actionDe(ad, destination, page, objet)
  const titre = ad.titre || undefined
  let corps: Record<string, string>
  if (m.genre === 'publication') {
    // La publication de la page telle quelle : ses réactions et commentaires restent.
    corps = { object_story_id: m.id.includes('_') ? m.id : `${page}_${m.id}` }
  } else if (m.genre === 'instagram') {
    const ig = await appelerMeta<{ instagram_business_account?: { id: string } }>(page, { fields: 'instagram_business_account' }, { jeton })
    if (!ig.instagram_business_account) throw new Error('La page choisie n’est pas reliée à un compte Instagram : choisis la page reliée à cet Instagram.')
    corps = {
      source_instagram_media_id: m.id,
      object_id: page,
      instagram_user_id: ig.instagram_business_account.id,
      ...(action ? { call_to_action: JSON.stringify({ type: action.cta.type, value: { ...action.cta.value, link: action.cta.value.link ?? action.lien } }) } : {}),
    }
  } else if (m.genre === 'image') {
    const spec = action
      ? { page_id: page, link_data: { image_hash: m.id, link: action.lien, message: ad.texte, ...(titre ? { name: titre } : {}), call_to_action: action.cta } }
      : { page_id: page, photo_data: { image_hash: m.id, caption: ad.texte } }
    corps = { object_story_spec: JSON.stringify(spec) }
  } else {
    const image = m.apercu || (await apercuVideo(jeton, m.id))
    if (!image) throw new Error('Meta n’a pas encore d’image d’aperçu pour cette vidéo : réessaie dans une minute.')
    const spec = {
      page_id: page,
      video_data: {
        video_id: m.id,
        image_url: image,
        message: ad.texte,
        ...(titre ? { title: titre } : {}),
        ...(action ? { call_to_action: { type: action.cta.type, value: { ...action.cta.value, link: action.cta.value.link ?? action.lien } } } : {}),
      },
    }
    corps = { object_story_spec: JSON.stringify(spec) }
  }
  const creatif = await appelerMeta<{ id: string }>(`act_${compte}/adcreatives`, { name: ad.nom, ...corps }, { jeton, methode: 'POST', corps: true })
  return creatif.id
}

export async function creerPubs(jeton: string, compte: string, page: string, destination: string | undefined, ads: AdAEnvoyer[], proprio: string | null = null, objet: ObjetPromu = {}) {
  const creees: PubCreee[] = []
  const ratees: PubRatee[] = []
  for (const ad of ads) {
    const manque = manqueAd(ad, destination, objet)
    if (manque) {
      ratees.push({ ad: ad.id, nom: ad.nom, raison: manque })
      continue
    }
    let etape = 'visuel'
    try {
      const nouvellePub = async (creatifId: string) => {
        etape = 'pub'
        const pub = await appelerMeta<{ id: string }>(
          `act_${compte}/ads`,
          { name: ad.nom, adset_id: ad.adsetMeta!, creative: JSON.stringify({ creative_id: creatifId }), status: 'PAUSED' },
          { jeton, methode: 'POST', corps: true },
        )
        creees.push({ ad: ad.id, meta: pub.id })
      }
      // Pub de catalogue : les produits de l'ensemble, avec leur nom et leur prix.
      if (objet.ensemble) {
        const creatif = await appelerMeta<{ id: string }>(
          (etape = 'créatif', `act_${compte}/adcreatives`),
          {
            name: ad.nom,
            product_set_id: objet.ensemble,
            object_story_spec: JSON.stringify({
              page_id: page,
              template_data: { link: ad.lien_final, message: ad.texte, name: '{{product.name}}', description: '{{product.price}}', call_to_action: { type: ad.cta || 'SHOP_NOW' } },
            }),
          },
          { jeton, methode: 'POST', corps: true },
        )
        await nouvellePub(creatif.id)
        continue
      }
      // Créatif pris dans la bibliothèque de Meta : rien à téléverser.
      if (ad.meta_media) {
        const creatifId = await creatifDepuisMeta(jeton, compte, page, destination, ad, objet)
        const pub = await appelerMeta<{ id: string }>(
          `act_${compte}/ads`,
          { name: ad.nom, adset_id: ad.adsetMeta!, creative: JSON.stringify({ creative_id: creatifId }), status: 'PAUSED' },
          { jeton, methode: 'POST', corps: true },
        )
        creees.push({ ad: ad.id, meta: pub.id })
        continue
      }
      const drive = await lireDrive(ad.drive_url, proprio)
      if (drive.probleme) throw new Error(drive.probleme)
      // Carrousel : chaque image du dossier devient une carte (2 à 10), avec le même lien.
      if (ad.format === 'carrousel') {
        const images = drive.fichiers.filter((f) => f.genre === 'image').sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }))
        if (images.length < 2 || images.length > 10) throw new Error(`Un carrousel prend de 2 à 10 images : le dossier en a ${images.length}.`)
        const action = actionDe(ad, destination, page, objet)
        if (!action) throw new Error('Un carrousel mène quelque part : donne l’adresse du site sur l’ad.')
        const cartes = []
        for (const f of images) cartes.push({ image_hash: await envoyerImage(jeton, compte, f, proprio), link: action.lien, call_to_action: action.cta, ...(ad.titre ? { name: ad.titre } : {}) })
        const creatif = await appelerMeta<{ id: string }>(
          (etape = 'créatif', `act_${compte}/adcreatives`),
          { name: ad.nom, object_story_spec: JSON.stringify({ page_id: page, link_data: { link: action.lien, message: ad.texte, child_attachments: cartes, multi_share_optimized: true, call_to_action: action.cta } }) },
          { jeton, methode: 'POST', corps: true },
        )
        await nouvellePub(creatif.id)
        continue
      }
      const choix = visuelDe(drive.fichiers)
      if (typeof choix === 'string') throw new Error(choix)
      const action = actionDe(ad, destination, page, objet)
      const titre = ad.titre || undefined
      let spec: Record<string, unknown>
      if (choix.visuel.genre === 'image') {
        const hash = await envoyerImage(jeton, compte, choix.visuel, proprio)
        spec = action
          ? { page_id: page, link_data: { image_hash: hash, link: action.lien, message: ad.texte, ...(titre ? { name: titre } : {}), call_to_action: action.cta } }
          : { page_id: page, photo_data: { image_hash: hash, caption: ad.texte } }
      } else {
        const { video, pret } = await envoyerVideo(jeton, compte, choix.visuel, proprio)
        if (!pret) throw new Error('Meta prépare encore la vidéo : reclique « Créer les pubs sur Meta » dans une ou deux minutes.')
        const apercu = choix.apercu ? { image_hash: await envoyerImage(jeton, compte, choix.apercu, proprio) } : { image_url: await apercuVideo(jeton, video) }
        if (!('image_hash' in apercu) && !apercu.image_url) throw new Error('Meta n’a pas encore d’image d’aperçu pour la vidéo : réessaie dans une minute.')
        spec = {
          page_id: page,
          video_data: {
            video_id: video,
            ...apercu,
            message: ad.texte,
            ...(titre ? { title: titre } : {}),
            ...(action ? { call_to_action: { type: action.cta.type, value: { ...action.cta.value, link: action.cta.value.link ?? action.lien } } } : {}),
          },
        }
      }
      const creatif = await appelerMeta<{ id: string }>((etape = 'créatif', `act_${compte}/adcreatives`), { name: ad.nom, object_story_spec: JSON.stringify(spec) }, { jeton, methode: 'POST', corps: true })
      etape = 'pub'
      const pub = await appelerMeta<{ id: string }>(
        `act_${compte}/ads`,
        { name: ad.nom, adset_id: ad.adsetMeta!, creative: JSON.stringify({ creative_id: creatif.id }), status: 'PAUSED' },
        { jeton, methode: 'POST', corps: true },
      )
      creees.push({ ad: ad.id, meta: pub.id })
    } catch (e) {
      ratees.push({ ad: ad.id, nom: ad.nom, raison: `${e instanceof Error ? e.message : 'Meta ne répond pas.'} (étape : ${etape}${e instanceof ErreurMeta ? `, code ${e.code}/${e.sous}` : ''})` })
    }
  }
  return { creees, ratees }
}
