import { PAYS, WILAYAS, lireZone, partiesObjectif } from './ads'
import { aujourdhui } from './calculs'
import { appelerMeta, ErreurMeta } from './meta-api'
import { lireAudience, lirePlacements, type AudienceMeta, type PlacementsMeta } from './meta'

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

// Ce que l'ad set optimise et où mène la pub, selon l'objectif de performance et le lieu de conversion.
// « page » : Meta demande la page Facebook dans l'ad set. Les autres cas ne s'envoient pas encore (pixel, formulaire, application…).
type Reglage = { optimisation: string; destination?: string; page?: boolean }
function reglageDe(lieu: string, performance: string): Reglage | null {
  const messagerie: Record<string, string> = { WhatsApp: 'WHATSAPP', Messenger: 'MESSENGER', 'Instagram Direct': 'INSTAGRAM_DIRECT' }
  if (performance === 'Conversations WhatsApp' && lieu === 'WhatsApp') return { optimisation: 'CONVERSATIONS', destination: 'WHATSAPP', page: true }
  if (performance === 'Conversations Messenger' && lieu === 'Messenger') return { optimisation: 'CONVERSATIONS', destination: 'MESSENGER', page: true }
  if (performance === 'Clics sur un lien' && messagerie[lieu]) return { optimisation: 'LINK_CLICKS', destination: messagerie[lieu], page: true }
  if (performance === 'Appels' && lieu === 'Appels') return { optimisation: 'QUALITY_CALL', destination: 'PHONE_CALL', page: true }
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
  if (lieu === 'Site Web') {
    const site: Record<string, Reglage> = {
      'Clics sur un lien': { optimisation: 'LINK_CLICKS', destination: 'WEBSITE' },
      'Vues de la page de destination': { optimisation: 'LANDING_PAGE_VIEWS', destination: 'WEBSITE' },
      Impressions: { optimisation: 'IMPRESSIONS', destination: 'WEBSITE' },
      'Couverture unique quotidienne': { optimisation: 'REACH', destination: 'WEBSITE' },
    }
    return site[performance] ?? null
  }
  return null
}

// Les devises que Meta compte sans centimes : un montant s'y écrit tel quel.
const SANS_CENTIMES = ['VND', 'JPY', 'KRW', 'CLP', 'COP', 'CRC', 'HUF', 'ISK', 'IDR', 'PYG', 'TWD']
export const versUnitesMeta = (montant: number, devise: string) => Math.round(montant * (SANS_CENTIMES.includes(devise) ? 1 : 100))

const CODES_PAYS: Record<string, string> = {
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
async function chercher(jeton: string, params: Record<string, string>): Promise<Cherche[]> {
  try {
    const r = await appelerMeta<{ data?: Cherche[] }>('search', params, { jeton, attente: 15_000 })
    return r.data ?? []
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

async function ciblageDe(jeton: string, a: AudienceMeta, zone: string, resume: string[], aCompleter: string[]) {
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
  if (a.audiences.length) aCompleter.push(`Audiences (${a.audiences.join(', ')}) : à choisir dans Meta`)
  if (a.exclues.length) aCompleter.push(`Audiences exclues (${a.exclues.join(', ')}) : à choisir dans Meta`)
  // Audience Advantage+ : Meta peut aller au-delà des suggestions, jamais au-delà des contrôles (lieux, âge minimum, langues).
  c.targeting_automation = { advantage_audience: a.advantage ? 1 : 0 }
  resume.push(a.advantage ? 'Audience Advantage+' : 'Audience stricte')
  return c
}

// Les placements manuels que Rubis sait écrire pour Meta ; les autres restent à cocher dans Meta.
function placementsDe(p: PlacementsMeta, resume: string[], aCompleter: string[]) {
  if (p.mode !== 'manuels') {
    resume.push('Placements Advantage+')
    return {}
  }
  const plateformes = new Set<string>()
  const fb = new Set<string>()
  const ig = new Set<string>()
  const messenger = new Set<string>()
  const carte: Record<string, () => void> = {
    Facebook: () => plateformes.add('facebook'),
    Instagram: () => plateformes.add('instagram'),
    'Audience Network': () => plateformes.add('audience_network'),
    Messenger: () => plateformes.add('messenger'),
    'Fil Facebook': () => fb.add('feed'),
    Marketplace: () => fb.add('marketplace'),
    'Stories Facebook': () => fb.add('story'),
    'Résultats de recherche': () => fb.add('search'),
    'Reels Facebook': () => fb.add('facebook_reels'),
    'Fil du profil Facebook': () => fb.add('profile_feed'),
    'Fil du profil Instagram': () => ig.add('profile_feed'),
    'Vidéos in-stream': () => fb.add('instream_video'),
    'Fil Instagram': () => ig.add('stream'),
    'Explorer Instagram': () => ig.add('explore'),
    'Stories Instagram': () => ig.add('story'),
    'Reels Instagram': () => ig.add('reels'),
  }
  for (const choix of p.choisis) {
    if (carte[choix]) carte[choix]()
    else aCompleter.push(`Placement « ${choix} » : à cocher dans Meta`)
  }
  if (fb.size) plateformes.add('facebook')
  if (ig.size) plateformes.add('instagram')
  if (plateformes.has('messenger')) messenger.add('messenger_home')
  resume.push(`Placements manuels : ${p.choisis.join(', ')}`)
  const sortie: Record<string, unknown> = { publisher_platforms: [...plateformes] }
  if (fb.size) sortie.facebook_positions = [...fb]
  if (ig.size) sortie.instagram_positions = [...ig]
  if (messenger.size) sortie.messenger_positions = [...messenger]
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
export async function preparerEnvoi(jeton: string, c: CampagneAEnvoyer): Promise<Preparation> {
  const { campagne: objectifCampagne, performance } = partiesObjectif(c.objectif)
  const objectif = OBJECTIFS[objectifCampagne] ?? ''
  const reglage = reglageDe(c.lieu ?? '', performance)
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
      const ciblage = await ciblageDe(jeton, audience, audience.lieux || c.zone, resume, aCompleter)
      const placements = placementsDe(lirePlacements(s.placements), resume, aCompleter)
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
        ? { daily_budget: versUnitesMeta(choix.budgetCampagne, choix.devise), bid_strategy: 'LOWEST_COST_WITHOUT_CAP' }
        : { is_adset_budget_sharing_enabled: false }),
    },
    { jeton, methode: 'POST' },
  )
  const crees: { id: string; meta: string }[] = []
  // Jamais de date de fin : la diffusion commence au jour prévu (ou tout de suite), et c'est toi qui l'arrêtes.
  const debut = choix.debut && choix.debut > aujourdhui() ? new Date(`${choix.debut}T00:00:00+01:00`).toISOString() : undefined
  try {
    for (const s of p.adsets) {
      const r = await appelerMeta<{ id: string }>(
        `act_${choix.compte}/adsets`,
        {
          name: s.nom,
          campaign_id: campagne.id,
          status: 'PAUSED',
          billing_event: 'IMPRESSIONS',
          optimization_goal: s.reglage.optimisation,
          ...(s.reglage.destination ? { destination_type: s.reglage.destination } : {}),
          ...(s.reglage.page ? { promoted_object: JSON.stringify({ page_id: choix.page }) } : {}),
          targeting: JSON.stringify({ ...s.ciblage, ...s.placements }),
          ...(debut ? { start_time: debut } : {}),
          ...(choix.mode === 'abo' ? { daily_budget: versUnitesMeta(choix.budgetsAdSets[s.id] ?? 0, choix.devise), bid_strategy: 'LOWEST_COST_WITHOUT_CAP' } : {}),
        },
        { jeton, methode: 'POST' },
      )
      crees.push({ id: s.id, meta: r.id })
    }
    return { campagne: campagne.id, adsets: crees, erreur: null as ErreurMeta | null }
  } catch (e) {
    return { campagne: campagne.id, adsets: crees, erreur: e instanceof ErreurMeta ? e : new ErreurMeta('Meta ne répond pas', 0, 0, 'autre') }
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
  for (const s of adsets) if (!ads.some((a) => a.adset_id === s.id)) bloquants.push(`L’ad set « ${s.name} » n’a aucune pub : ajoute ses pubs dans Meta.`)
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
