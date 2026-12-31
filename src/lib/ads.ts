// Le plan média : listes des menus déroulants, noms composés, coûts de la période et objectifs calculés.
// Les budgets pub et les coûts sont en dollars.

export const PLATEFORMES = ['Meta', 'TikTok', 'Google Ads', 'Snapchat', 'LinkedIn', 'YouTube'] as const

// Comme dans Meta : un objectif de campagne, puis un lieu de conversion, puis un objectif de performance.
// Le coût de la période se règle par objectif de performance, dans son objectif de campagne : « Interactions · Conversations WhatsApp ».
// C'est cette clé que la campagne garde dans « objectif ».
export type Objectif = { nom: string; resultats: string; par: string; cpm: boolean }

// Chaque objectif de performance a son résultat et son coût : pour mille impressions (CPM), ou par résultat.
const PERFORMANCES: Record<string, [resultats: string, par: string, cpm?: true]> = {
  Couverture: ['personnes touchées', '', true],
  Impressions: ['impressions', '', true],
  'Mémorisation publicitaire': ['impressions', '', true],
  'Couverture unique quotidienne': ['personnes touchées', '', true],
  'Vues ThruPlay': ['vues ThruPlay', 'vue'],
  'Vues de 2 s': ['vues de 2 s', 'vue'],
  'Vues de la page de destination': ['vues de la page', 'vue'],
  'Clics sur un lien': ['clics', 'clic'],
  'Visites du profil': ['visites du profil', 'visite'],
  Appels: ['appels', 'appel'],
  'Conversations WhatsApp': ['conversations', 'conversation'],
  'Conversations Messenger': ['conversations', 'conversation'],
  'Conversations Instagram': ['conversations', 'conversation'],
  'Interactions avec la publication': ['interactions', 'interaction'],
  'Réponses aux évènements': ['réponses', 'réponse'],
  'Rappels programmés': ['rappels', 'rappel'],
  Conversions: ['conversions', 'conversion'],
  'Valeur des conversions': ['conversions', 'conversion'],
  'Évènements d’application': ['évènements', 'évènement'],
  Installations: ['installations', 'installation'],
  Prospects: ['prospects', 'prospect'],
  'Prospects de conversion': ['prospects', 'prospect'],
  'Prospects par message': ['prospects', 'prospect'],
  'Achats par message': ['achats', 'achat'],
}
const SITE = ['Vues de la page de destination', 'Clics sur un lien', 'Couverture unique quotidienne', 'Impressions']
const VENTES_SITE = ['Valeur des conversions', 'Conversions', ...SITE]

// Objectif de campagne, puis ses lieux de conversion, puis les objectifs de performance de chaque lieu.
export const OBJECTIFS_CAMPAGNE: { nom: string; lieux: [lieu: string, performances: string[]][] }[] = [
  { nom: 'Notoriété', lieux: [['Sur votre publicité', ['Couverture', 'Impressions', 'Mémorisation publicitaire', 'Vues ThruPlay', 'Vues de 2 s']]] },
  {
    nom: 'Trafic',
    lieux: [
      ['Site Web', SITE],
      ['Application', SITE],
      ['Applications de messagerie', ['Clics sur un lien']],
      ['Instagram ou Facebook', ['Visites du profil']],
      ['Appels', ['Appels']],
      ['Site Web et appels', ['Clics sur un lien', 'Appels']],
    ],
  },
  {
    nom: 'Interactions',
    lieux: [
      ['WhatsApp', ['Conversations WhatsApp', 'Clics sur un lien']],
      ['Messenger', ['Conversations Messenger', 'Clics sur un lien']],
      ['Instagram Direct', ['Conversations Instagram', 'Clics sur un lien']],
      ['Sur votre publicité', ['Interactions avec la publication', 'Vues ThruPlay', 'Vues de 2 s', 'Réponses aux évènements', 'Rappels programmés']],
      ['Site Web', ['Conversions', ...SITE]],
      ['Application', ['Évènements d’application', 'Vues de la page de destination', 'Clics sur un lien', 'Couverture unique quotidienne']],
      ['Instagram ou Facebook', ['Visites du profil']],
      ['Appels', ['Appels']],
      ['Vidéo Instagram en direct', ['Interactions avec la publication']],
    ],
  },
  {
    nom: 'Prospects',
    lieux: [
      ['Site Web', VENTES_SITE],
      ['Formulaires instantanés', ['Prospects', 'Prospects de conversion']],
      ['WhatsApp', ['Prospects par message', 'Conversations WhatsApp']],
      ['Messenger', ['Prospects par message', 'Conversations Messenger']],
      ['Instagram Direct', ['Prospects par message', 'Conversations Instagram']],
      ['Appels', ['Appels']],
      ['Application', ['Évènements d’application']],
      ['Site Web et formulaires instantanés', ['Prospects', 'Conversions']],
      ['Site Web et appels', ['Conversions', 'Appels']],
      ['Formulaires instantanés et Messenger', ['Prospects']],
      ['Vidéo Instagram en direct', ['Prospects']],
    ],
  },
  { nom: 'Promotion de l’app', lieux: [['Application', ['Installations', 'Évènements d’application', 'Valeur des conversions']]] },
  {
    nom: 'Ventes',
    lieux: [
      ['Site Web', VENTES_SITE],
      ['Application', ['Évènements d’application', 'Valeur des conversions', 'Vues de la page de destination', 'Clics sur un lien']],
      ['Site Web et application', ['Conversions', 'Valeur des conversions']],
      ['WhatsApp', ['Achats par message', 'Conversations WhatsApp']],
      ['Messenger', ['Achats par message', 'Conversations Messenger']],
      ['Instagram Direct', ['Achats par message', 'Conversations Instagram']],
      ['Appels', ['Appels']],
    ],
  },
]

// La clé de coût d'un objectif de performance : « Interactions · Conversations WhatsApp ». Et l'inverse.
export const cleObjectif = (campagne: string, performance: string) => `${campagne} · ${performance}`
export const partiesObjectif = (cle: string) => {
  const i = cle.indexOf(' · ')
  return i < 0 ? { campagne: cle, performance: '' } : { campagne: cle.slice(0, i), performance: cle.slice(i + 3) }
}
export const lieuxDe = (campagne: string) => OBJECTIFS_CAMPAGNE.find((o) => o.nom === campagne)?.lieux ?? []
export const performancesDe = (campagne: string, lieu: string) => lieuxDe(campagne).find(([l]) => l === lieu)?.[1] ?? []

// Tous les objectifs de performance, un par objectif de campagne : la liste des coûts à régler.
export const OBJECTIFS: Objectif[] = OBJECTIFS_CAMPAGNE.flatMap((o) =>
  [...new Set(o.lieux.flatMap(([, p]) => p))].map((p) => {
    const [resultats, par, cpm] = PERFORMANCES[p]
    return { nom: cleObjectif(o.nom, p), resultats, par, cpm: Boolean(cpm) }
  }),
)
// Les objectifs d'avant (une seule liste) : les anciennes campagnes les gardent.
const ANCIENS: Objectif[] = [
  { nom: 'Notoriété', resultats: 'impressions', par: '', cpm: true },
  { nom: 'Trafic', resultats: 'clics', par: 'clic', cpm: false },
  { nom: 'Interactions', resultats: 'interactions', par: 'interaction', cpm: false },
  { nom: 'Interactions par message', resultats: 'conversations', par: 'conversation', cpm: false },
  { nom: 'Prospects', resultats: 'prospects', par: 'prospect', cpm: false },
  { nom: 'Ventes', resultats: 'ventes', par: 'vente', cpm: false },
  { nom: 'Ventes par message', resultats: 'conversations', par: 'conversation', cpm: false },
  { nom: 'Vues de vidéo', resultats: 'vues de vidéo', par: 'vue', cpm: false },
  { nom: 'Appels WhatsApp', resultats: 'conversations', par: 'conversation', cpm: false },
]
export const trouverObjectif = (nom: string) => OBJECTIFS.find((o) => o.nom === nom) ?? ANCIENS.find((o) => o.nom === nom)

// Une campagne de Meta rangée dans le plan : son objectif de campagne chez Meta, et le genre de résultat que Meta compte pour
// elle, disent l'objectif de performance (« Interactions · Appels », « Notoriété · Couverture »). Le plan et l'espace du client
// écrivent alors « appels » ou « personnes touchées », pas « interactions » ou « impressions ».
// Sans genre reconnu, ou pour un genre que le pixel compte (prospects, achats) : l'objectif de campagne seul, comme avant.
const OBJECTIF_DE_META: Record<string, string> = {
  OUTCOME_AWARENESS: 'Notoriété',
  OUTCOME_TRAFFIC: 'Trafic',
  OUTCOME_ENGAGEMENT: 'Interactions',
  OUTCOME_LEADS: 'Prospects',
  OUTCOME_SALES: 'Ventes',
  OUTCOME_APP_PROMOTION: 'Promotion de l’app · Installations',
}
const PERFORMANCE_DE_META: Record<string, string> = {
  reach: 'Couverture',
  impressions: 'Impressions',
  click_to_call_native_call_placed: 'Appels',
  click_to_call_call_confirm: 'Appels',
  video_thruplay_watched_actions: 'Vues ThruPlay',
  video_continuous_2_sec_watched_actions: 'Vues de 2 s',
  omni_landing_page_view: 'Vues de la page de destination',
  landing_page_view: 'Vues de la page de destination',
  link_click: 'Clics sur un lien',
  profile_visit_view: 'Visites du profil',
  total_profile_visits: 'Visites du profil',
  post_interaction_gross: 'Interactions avec la publication',
  post_engagement: 'Interactions avec la publication',
  page_engagement: 'Interactions avec la publication',
}
// Une campagne de TikTok rangée dans le plan (Media buying, 24/12/2026) : son objectif chez TikTok dit l'objectif de performance,
// celui que la lecture de TikTok sait compter (personnes touchées, vues de 6 s, clics, visites du profil, conversions).
const OBJECTIF_DE_TIKTOK: Record<string, string> = {
  REACH: 'Notoriété · Couverture',
  RF_REACH: 'Notoriété · Couverture',
  VIDEO_VIEWS: 'Notoriété · Vues ThruPlay',
  TRAFFIC: 'Trafic · Clics sur un lien',
  ENGAGEMENT: 'Interactions · Visites du profil',
  LEAD_GENERATION: 'Prospects · Prospects',
  WEB_CONVERSIONS: 'Ventes · Conversions',
  PRODUCT_SALES: 'Ventes · Conversions',
  APP_PROMOTION: 'Promotion de l’app · Installations',
}
export const objectifDeTiktok = (objectif: string): Objectif => trouverObjectif(OBJECTIF_DE_TIKTOK[objectif] ?? 'Trafic · Clics sur un lien') ?? trouverObjectif('Trafic')!

export function objectifDeMeta(objectif: string, resultatType: string | null | undefined): Objectif {
  const generique = OBJECTIF_DE_META[objectif] ?? 'Trafic'
  const performance = PERFORMANCE_DE_META[(resultatType ?? '').replace(/^actions:/, '')]
  const precis = performance ? OBJECTIFS.find((o) => o.nom === cleObjectif(partiesObjectif(generique).campagne, performance)) : undefined
  return precis ?? trouverObjectif(generique) ?? trouverObjectif('Trafic')!
}

// Devises proposées pour un compte pub (on peut en taper une autre).
export const DEVISES = ['Dollar', 'AED', 'Roupie', 'Euro']

// Wilayas proposées pour la zone d'une campagne (on peut en taper plusieurs, séparées par une virgule).
export const ZONES = ['Toute l’Algérie', 'Alger', 'Blida', 'Chlef', 'Oran', 'Constantine', 'Sétif', 'Annaba', 'Tizi Ouzou', 'Béjaïa', 'Tlemcen', 'Batna', 'Boumerdès', 'Tipaza']

// Les lieux qu'on peut viser, comme dans Meta : des pays, et les wilayas d'Algérie.
export const PAYS = ['Algérie', 'France', 'Tunisie', 'Maroc', 'Libye', 'Mauritanie', 'Égypte', 'Belgique', 'Suisse', 'Espagne', 'Italie', 'Allemagne', 'Royaume-Uni', 'Canada', 'États-Unis', 'Turquie', 'Émirats arabes unis', 'Arabie saoudite', 'Qatar', 'Sénégal', 'Côte d’Ivoire', 'Mali', 'Niger']
export const WILAYAS = ['Adrar', 'Chlef', 'Laghouat', 'Oum El Bouaghi', 'Batna', 'Béjaïa', 'Biskra', 'Béchar', 'Blida', 'Bouira', 'Tamanrasset', 'Tébessa', 'Tlemcen', 'Tiaret', 'Tizi Ouzou', 'Alger', 'Djelfa', 'Jijel', 'Sétif', 'Saïda', 'Skikda', 'Sidi Bel Abbès', 'Annaba', 'Guelma', 'Constantine', 'Médéa', 'Mostaganem', 'M’Sila', 'Mascara', 'Ouargla', 'Oran', 'El Bayadh', 'Illizi', 'Bordj Bou Arréridj', 'Boumerdès', 'El Tarf', 'Tindouf', 'Tissemsilt', 'El Oued', 'Khenchela', 'Souk Ahras', 'Tipaza', 'Mila', 'Aïn Defla', 'Naâma', 'Aïn Témouchent', 'Ghardaïa', 'Relizane', 'Timimoun', 'Bordj Badji Mokhtar', 'Ouled Djellal', 'Béni Abbès', 'In Salah', 'In Guezzam', 'Touggourt', 'Djanet', 'El M’Ghair', 'El Meniaa']

// Une zone s'écrit « Alger, Blida, sauf Oran » : les lieux inclus, puis les lieux exclus.
export function lireZone(zone: string): { inclus: string[]; exclus: string[] } {
  const [a, b = ''] = zone.split(/,?\s*sauf\s+/)
  const liste = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean)
  return { inclus: liste(a), exclus: liste(b) }
}
export const ecrireZone = (inclus: string[], exclus: string[]) => [inclus.join(', '), exclus.length ? `sauf ${exclus.join(', ')}` : ''].filter(Boolean).join(', ')

// Trimestre d'un jour (AAAA-MM-JJ) : « 2026-T4 », et son nom : « 4e trimestre 2026 ».
export const trimestreDe = (jour: string) => `${jour.slice(0, 4)}-T${Math.ceil(Number(jour.slice(5, 7)) / 3)}`
export const nomTrimestre = (t: string) => `${t.slice(6) === '1' ? '1er' : `${t.slice(6)}e`} trimestre ${t.slice(0, 4)}`

// Premier et dernier jour d'un trimestre (« 2026-T4 » : du 2026-10-01 au 2026-12-31).
export const bornesTrimestre = (t: string): [string, string] => {
  const n = Math.min(4, Math.max(1, Number(t.slice(6)) || 1))
  return [`${t.slice(0, 4)}-${String(n * 3 - 2).padStart(2, '0')}-01`, `${t.slice(0, 4)}-${['03-31', '06-30', '09-30', '12-31'][n - 1]}`]
}

// Coût en dollars : quatre décimales sous 10 cents (0,0030), deux au-dessus (1,20).
export const ecrireCout = (n: number) => (n < 0.1 ? n.toFixed(4) : n.toFixed(2)).replace('.', ',')
// « CPM 1,20 $ » ou « 0,60 $ par conversation ».
export const nomCout = (cout: number, o: Pick<Objectif, 'cpm' | 'par'> | undefined) =>
  o?.cpm ? `CPM ${ecrireCout(cout)} $` : `${ecrireCout(cout)} $${o?.par ? ` par ${o.par}` : ''}`
// « CPM » ou « Par conversation ».
export const uniteCout = (o: Pick<Objectif, 'cpm' | 'par'> | undefined) => (o?.cpm ? 'CPM' : o?.par ? `Par ${o.par}` : 'Par résultat')

// Coût réel constaté : le dépensé divisé par le résultat (pour mille impressions au CPM). Rien sans résultat.
export const coutReel = (depense: number, resultat: number, cpm: boolean) =>
  resultat > 0 && depense > 0 ? (cpm ? (depense / resultat) * 1000 : depense / resultat) : null
// Écart du coût réel avec le coût réglé : « −8 %, moins cher », « +3 %, plus cher », « Pareil ».
export const ecartCout = (reel: number, regle: number) => {
  const p = regle > 0 ? Math.round((reel / regle - 1) * 100) : 0
  return p === 0 ? 'Pareil' : `${p > 0 ? '+' : '−'}${Math.abs(p)}\u00A0%, ${p > 0 ? 'plus cher' : 'moins cher'}`
}

// Objectif calculé d'un budget pub : au CPM, par milliers d'impressions entiers ; sinon, le budget divisé par le coût.
export const objectifCalcule = (budgetUsd: number, cout: number, cpm: boolean) =>
  cout > 0 ? (cpm ? Math.floor(budgetUsd / cout) * 1000 : Math.round(budgetUsd / cout)) : 0

// Le prix client (maquettes validées par Ahmad le 29/12/2026) : ce que le client paie un résultat dans le plan média, en
// dinars (pour 1 000 impressions au CPM). Le coût prévu en dollars en est tiré au prix du dollar de son budget : pour ce
// client, 1 $ de pub vaut « budget vendu ÷ vrai budget pub en dollars » DA. Dix décimales, pour que l'objectif tombe juste
// (3 DA à 662,50 DA le dollar : 200 000 vues, pas 201 258).
export const daParDollar = (budget: number, dollars: number) => (budget > 0 && dollars > 0 ? budget / dollars : 0)
export const coutDuPrix = (prix: number, taux: number) => (prix > 0 && taux > 0 ? Math.round((prix / taux) * 1e10) / 1e10 : 0)
// « 3 », « 2,5 », « 1 000 » : un prix en dinars, au centime près, tel qu'il se relit dans la case.
export const ecrirePrix = (n: number) => (Math.round(n * 100) / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, ' ')
// Le prix saisi (« 2,55 », « 1 200 ») ; rien s'il est vide ou illisible.
export const lirePrix = (saisi: string) => {
  const n = Number(saisi.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'))
  return saisi.trim() && Number.isFinite(n) ? n : null
}

// Une campagne déjà terminée, entrée à la main : ce qu'elle a dépensé dans la devise de son compte, ramené au dollar avec le
// taux du compte, et son coût réel (au CPM, ou par résultat). Rubis n'a pas son plan : son objectif vaut son résultat.
export function calculPassee(depense: number, tauxDollar: number | null | undefined, resultat: number, cpm: boolean) {
  const depenseUsd = Math.round((depense / (tauxDollar && tauxDollar > 0 ? tauxDollar : 1)) * 100) / 100
  const reel = resultat > 0 && depenseUsd > 0 ? (cpm ? (depenseUsd / resultat) * 1000 : depenseUsd / resultat) : null
  // Le coût s'enregistre à quatre décimales, et jamais à zéro. Sans résultat : 1 $, comme pour une campagne Meta rangée.
  const cout = reel === null ? 1 : Math.max(0.0001, Math.round(reel * 10000) / 10000)
  return { depenseUsd, reel, cout, objectif: Math.max(0, Math.min(Math.round(resultat), 2_000_000_000)) }
}

// ---------- Noms composés ----------

const sansAccents = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '')
const colle = (t: string) => t.trim().replace(/\s+/g, '-')

// Nom d'une campagne : numéro du budget (sans espace), date, plateforme, objectif, numéro d'ordre.
// La zone n'y est pas : elle peut changer en cours de route.
export const nomCampagne = (budget: string, date: string, plateforme: string, objectif: string, ordre: number) =>
  `${budget.replace(/\s+/g, '')}_${date}_${colle(plateforme)}_${colle(partiesObjectif(objectif).campagne)}_${ordre}`
// Le début du nom : le client, puis le bon de commande (« Client-Essai_BC 2026-001 »).
export const clientEtBudget = (client: string, budget: string) => {
  const c = colle(sansAccents(client).replace(/[_/\\]+/g, ' '))
  return c ? `${c}_${budget}` : budget
}
// La date gravée dans le nom d'une campagne (jour où elle a été ajoutée au plan).
export const dateDuNom = (nom: string) => nom.match(/_(\d{4}-\d{2}-\d{2})_/)?.[1]
// Ad set et ad : le nom de la campagne, puis _AS1, puis _AS1_AD1.
export const nomAdSet = (campagne: string, ordre: number) => `${campagne}_AS${ordre}`
export const nomAd = (campagne: string, adset: number, ad: number) => `${campagne}_AS${adset}_AD${ad}`

// UTM d'un ad dont la destination est un site web : la source vient de la plateforme, la campagne vient du nom,
// et le contenu dit sa place dans la campagne (as1_ad1). Tout en minuscules, sans accents.
export const utmAd = (plateforme: string, campagne: string, adset: number, ad: number) => ({
  source: sansAccents(plateforme).toLowerCase().replace(/\s+/g, ''),
  medium: 'paid_social',
  campaign: sansAccents(campagne).toLowerCase(),
  content: `as${adset}_ad${ad}`,
})
export const lienFinal = (url: string, u: ReturnType<typeof utmAd>) =>
  `${url}${url.includes('?') ? '&' : '?'}utm_source=${u.source}&utm_medium=${u.medium}&utm_campaign=${encodeURIComponent(u.campaign)}&utm_content=${u.content}`

export const LIENS: [string, string][] = [
  ['site', 'Site web'],
  ['whatsapp', 'WhatsApp'],
  ['appel', 'Appel'],
  ['autre', 'Autre lien'],
  ['aucun', 'Pas de lien'],
]
export const CREATIFS: [string, string][] = [
  ['afournir', 'À fournir'],
  ['recu', 'Reçu'],
  ['valide', 'Validé'],
]
export const ETATS_CAMPAGNE: Record<string, string> = { alancer: 'À lancer', encours: 'En cours', pause: 'En pause', terminee: 'Terminée' }

// Mes limites par plateforme : [ad sets par campagne, ads par ad set] ; null = pas de limite.
export type Limites = Record<string, [number | null, number | null]>
export const limiteDe = (limites: Limites, plateforme: string): [number | null, number | null] => limites[plateforme] ?? [null, null]

// ---------- Résultats et suivi ----------

type AdsSuivis = {
  adsets: { ads: { resultat: number; depense_usd: number; resultats_au: string | null }[] }[]
  meta?: { resultat: number; depense_usd: number } | null
}
// Le résultat et le dépensé d'une campagne : ceux de Meta quand elle y est suivie, sinon le total de ses ads importées.
export const resultatDe = (c: AdsSuivis) => (c.meta ? c.meta.resultat : c.adsets.reduce((s, a) => s + a.ads.reduce((t, x) => t + x.resultat, 0), 0))
export const depenseDe = (c: AdsSuivis) =>
  c.meta ? c.meta.depense_usd : Math.round(c.adsets.reduce((s, a) => s + a.ads.reduce((t, x) => t + x.depense_usd, 0), 0) * 100) / 100
// Date du dernier import reçu par une de ses ads.
export const importeAu = (c: AdsSuivis) => c.adsets.flatMap((a) => a.ads.map((x) => x.resultats_au ?? '')).sort().pop() || null

// En retard : la campagne n'est pas terminée, et son résultat avance moins vite que son budget.
export function avancement(c: { etat: string; budget_usd: number; objectif_calcule: number } & AdsSuivis) {
  const resultat = resultatDe(c)
  const depense = depenseDe(c)
  const partBudget = c.budget_usd > 0 ? Math.round((depense / c.budget_usd) * 100) : 0
  const partObjectif = c.objectif_calcule > 0 ? Math.round((resultat / c.objectif_calcule) * 100) : 0
  const depasse = c.objectif_calcule > 0 && resultat >= c.objectif_calcule
  const retard = c.etat !== 'terminee' && c.etat !== 'alancer' && !depasse && partObjectif < partBudget
  return { resultat, depense, partBudget, partObjectif, depasse, retard }
}

// Jours entre aujourd'hui et la date de fin prévue (négatif si elle est passée).
export const joursRestants = (fin: string, jour: string) => Math.round((Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${jour}T00:00:00Z`)) / 86400000)

// Les actions possibles sur une campagne, selon son état.
export const ACTIONS: Record<string, [string, string, string][]> = {
  alancer: [['lancer', 'Lancer', 'La campagne passe « En cours ».']],
  encours: [
    ['pause', 'Mettre en pause', 'La campagne passe « En pause ».'],
    ['arreter', 'Arrêter', 'Elle passe « Terminée » et ne garde que ce qu’elle a dépensé : le reste redevient à répartir.'],
  ],
  pause: [
    ['reprendre', 'Reprendre', 'La campagne repasse « En cours ».'],
    ['arreter', 'Arrêter', 'Elle passe « Terminée » et ne garde que ce qu’elle a dépensé : le reste redevient à répartir.'],
  ],
  terminee: [],
}

// Une demande de campagne envoyée par un client : une ligne « Libellé : valeur » par champ.
export function champsDemande(texte: string): Record<string, string> {
  const champs: Record<string, string> = {}
  for (const ligne of texte.split('\n')) {
    const i = ligne.indexOf(' : ')
    const cle = i > 0 ? ligne.slice(0, i).trim() : ''
    // Le premier libellé l'emporte : une ligne plus bas ne peut pas remplacer un champ.
    if (cle && !(cle in champs)) champs[cle] = ligne.slice(i + 3).trim()
    // Tout ce qui suit « Précisions » est du texte libre.
    if (cle === 'Précisions') break
  }
  return champs
}
// « 15/12/2026 » devient « 2026-12-15 ».
export const jourDemande = (v?: string) => (v && /^\d{2}\/\d{2}\/\d{4}$/.test(v) ? v.split('/').reverse().join('-') : '')

// Ce qui manque à une campagne pour partir sur sa plateforme ; vide : elle est prête. Partagé par Media planning et par le
// planning des projets (31/12/2026).
export function manqueCampagne(c: { budget_usd: number; debut: string | null; adsets: { ordre: number; ads: { ordre: number; creatif: string; meta_media?: unknown }[] }[] }): string {
  if (c.budget_usd <= 0) return 'Il manque le budget.'
  if (c.adsets.length === 0) return 'Il manque un ad set.'
  if (c.adsets.some((a) => a.ads.length === 0)) return 'Un ad set n’a pas d’ad.'
  const ads = c.adsets.flatMap((a) => a.ads.map((x) => ({ ...x, adset: a.ordre })))
  const sans = ads.find((x) => x.creatif !== 'valide' && !x.meta_media)
  if (sans) return `Il manque le créatif validé de l’ad ${sans.adset}.${sans.ordre}.`
  if (!c.debut) return 'Il manque la date de début.'
  return ''
}
