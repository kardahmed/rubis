// Ce que Meta écrit en codes, dit en clair : la devise d'un compte, l'état d'une campagne, son objectif, le genre de ses résultats.

const NB = ' '
const milliers = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, NB)
const deuxDecimales = (n: number) => {
  const [entier, decimales] = (Math.round(n * 100) / 100).toFixed(2).split('.')
  return `${milliers(entier)},${decimales}`
}

// Une devise de Meta : son nom au singulier (« 1 roupie = 0,012 $ ») et la façon d'écrire un montant.
const DEVISES: Record<string, { un: string; apres: string }> = {
  USD: { un: 'dollar', apres: '$' },
  EUR: { un: 'euro', apres: '€' },
  GBP: { un: 'livre', apres: '£' },
  INR: { un: 'roupie', apres: 'roupies' },
  AED: { un: 'dirham', apres: 'dirhams' },
  VND: { un: 'dong', apres: 'dongs' },
  DZD: { un: 'dinar', apres: 'DA' },
  MAD: { un: 'dirham marocain', apres: 'dirhams' },
  TND: { un: 'dinar tunisien', apres: 'dinars' },
  SAR: { un: 'riyal', apres: 'riyals' },
  CAD: { un: 'dollar canadien', apres: '$ CA' },
  TRY: { un: 'livre turque', apres: 'livres' },
  EGP: { un: 'livre égyptienne', apres: 'livres' },
}
export const uniteDevise = (devise: string) => DEVISES[devise]?.un ?? devise
// « 63 751,02 roupies », « 765,01 $ ».
export const montantDevise = (n: number, devise: string) => `${deuxDecimales(n)}${NB}${DEVISES[devise]?.apres ?? devise}`
export const enDollars = (n: number) => `${deuxDecimales(n)}${NB}$`

// Un petit prix garde quatre décimales : « 0,0005 $ » le ThruPlay ne s'arrondit pas à zéro.
const quatreDecimales = (n: number) => {
  const [entier, decimales] = (Math.round(n * 10000) / 10000).toFixed(4).split('.')
  return `${milliers(entier)},${decimales}`
}
const ecrire = (n: number, fin: boolean) => (fin && Math.abs(n) < 0.1 && n !== 0 ? quatreDecimales(n) : deuxDecimales(n))

// Un montant lu chez Meta, dit en dollars quand il n'est pas en dollars et que sa conversion est connue.
// « dollars » : le même montant en dollars, chaque jour au taux de son jour. Vide : pas encore connu.
// « fin » : un prix à l'unité, qui peut être tout petit.
export function enDollarsSiPossible(n: number, devise: string, dollars: number | null, fin = false) {
  const dans = (x: number, d: string) => `${ecrire(x, fin)}${NB}${DEVISES[d]?.apres ?? d}`
  if (devise === 'USD') return { dollars: n, dit: dans(n, 'USD'), dessous: '' }
  if (dollars === null) return { dollars: null, dit: dans(n, devise), dessous: '' }
  return { dollars, dit: dans(dollars, 'USD'), dessous: dans(n, devise) }
}

// Le coût d'un résultat. Pour des personnes touchées ou des impressions, il se dit pour mille.
export function coutParResultat(depense: number, dollars: number | null, resultats: number | null, type: string, devise: string) {
  if (!resultats || resultats <= 0 || depense <= 0) return null
  const fois = type === 'reach' || type === 'impressions' ? 1000 : 1
  const cout = enDollarsSiPossible((depense / resultats) * fois, devise, dollars === null ? null : (dollars / resultats) * fois, true)
  return { dit: cout.dit, dessous: fois === 1000 ? `les 1${NB}000 ${type === 'reach' ? 'personnes' : 'impressions'}` : cout.dessous }
}

type Ton = 'ok' | 'attention' | 'alerte' | 'neutre' | 'discret'
// Le libellé s'accorde : une campagne ou une pub « archivée », un ad set « archivé ».
const DIFFUSIONS: Record<string, { label: string; masculin?: string; ton: Ton }> = {
  ACTIVE: { label: 'En diffusion', ton: 'ok' },
  PAUSED: { label: 'En pause', ton: 'neutre' },
  CAMPAIGN_PAUSED: { label: 'Campagne en pause', ton: 'neutre' },
  ADSET_PAUSED: { label: 'Ad set en pause', ton: 'neutre' },
  ARCHIVED: { label: 'Archivée', masculin: 'Archivé', ton: 'discret' },
  DELETED: { label: 'Supprimée', masculin: 'Supprimé', ton: 'discret' },
  WITH_ISSUES: { label: 'Problème sur Meta', ton: 'alerte' },
  DISAPPROVED: { label: 'Refusée par Meta', masculin: 'Refusé par Meta', ton: 'alerte' },
  PENDING_BILLING_INFO: { label: 'Paiement à régler', ton: 'alerte' },
  PENDING_REVIEW: { label: 'En examen', ton: 'attention' },
  IN_PROCESS: { label: 'En préparation', ton: 'attention' },
  PREAPPROVED: { label: 'Approuvée, pas lancée', masculin: 'Approuvé, pas lancé', ton: 'attention' },
}
// L'état de diffusion d'une campagne, d'un ad set ou d'une pub.
// Meta dit « active » même quand la date de fin est passée, ou quand plus aucune pub ne peut tourner : Rubis le dit comme c'est.
// « finie » : la date de fin prévue est passée. « muette » : allumée, mais aucune de ses pubs n'est en diffusion.
// « apprentissage » (maquette validée le 27/12/2026) : celui de l'ad set, que ses pubs montrent aussi, comme dans le Gestionnaire.
export function diffusionMeta(etat: string, o: { masculin?: boolean; finie?: boolean; muette?: boolean; apprentissage?: string } = {}): { label: string; ton: Ton } {
  if (etat === 'ACTIVE' && o.finie) return { label: o.masculin ? 'Terminé' : 'Terminée', ton: 'discret' }
  if (etat === 'ACTIVE' && o.muette) return { label: 'Aucune pub en diffusion', ton: 'neutre' }
  if (etat === 'ACTIVE' && o.apprentissage === 'LEARNING') return { label: 'Apprentissage', ton: 'ok' }
  if (etat === 'ACTIVE' && o.apprentissage === 'FAIL') return { label: 'Apprentissage limité', ton: 'attention' }
  const d = DIFFUSIONS[etat]
  if (!d) return { label: etat ? etat.toLowerCase().replace(/_/g, ' ') : 'État inconnu', ton: 'discret' }
  return { label: o.masculin && d.masculin ? d.masculin : d.label, ton: d.ton }
}
// Une date de fin prévue est passée. « jour » : aujourd'hui, « 2026-12-07 ».
export const finPassee = (fin: string | null, jour: string) => !!fin && fin.slice(0, 10) < jour
export const ICONE_DIFFUSION = { ok: 'coche', attention: 'horloge', alerte: 'alerte', neutre: 'demi', discret: 'croix' } as const

const OBJECTIFS: Record<string, string> = {
  OUTCOME_AWARENESS: 'Notoriété',
  OUTCOME_ENGAGEMENT: 'Interactions',
  OUTCOME_TRAFFIC: 'Trafic',
  OUTCOME_LEADS: 'Prospects',
  OUTCOME_SALES: 'Ventes',
  OUTCOME_APP_PROMOTION: 'Promotion d’application',
  REACH: 'Notoriété',
  BRAND_AWARENESS: 'Notoriété',
  VIDEO_VIEWS: 'Vues de vidéo',
  POST_ENGAGEMENT: 'Interactions',
  PAGE_LIKES: 'Interactions',
  MESSAGES: 'Messages',
  LINK_CLICKS: 'Trafic',
  LEAD_GENERATION: 'Prospects',
  CONVERSIONS: 'Ventes',
  APP_INSTALLS: 'Promotion d’application',
}
export const objectifMeta = (objectif: string) => OBJECTIFS[objectif] ?? (objectif ? objectif.toLowerCase().replace(/_/g, ' ') : '')

// Le genre de résultat que Meta compte pour une campagne : ce pour quoi elle est réglée.
const RESULTATS: Record<string, string> = {
  reach: 'personnes touchées',
  impressions: 'impressions',
  click_to_call_native_call_placed: 'appels',
  click_to_call_call_confirm: 'appels',
  video_thruplay_watched_actions: 'ThruPlays',
  video_continuous_2_sec_watched_actions: 'vues de 2 secondes',
  'onsite_conversion.messaging_conversation_started_7d': 'conversations',
  'onsite_conversion.total_messaging_connection': 'conversations',
  profile_visit_view: 'visites du profil',
  total_profile_visits: 'visites du profil',
  post_interaction_gross: 'interactions',
  post_engagement: 'interactions',
  page_engagement: 'interactions',
  like: 'mentions J’aime',
  omni_landing_page_view: 'vues de la page',
  landing_page_view: 'vues de la page',
  link_click: 'clics sur le lien',
  'onsite_conversion.purchase': 'achats',
  omni_purchase: 'achats',
  purchase: 'achats',
  lead: 'prospects',
  'onsite_conversion.lead_grouped': 'prospects',
  // Ce que le pixel du site compte (15/12/2026 : « offsite conversion.fb pixel lead » s'affichait tel quel).
  'offsite_conversion.fb_pixel_lead': 'prospects',
  'offsite_conversion.fb_pixel_purchase': 'achats',
  'offsite_conversion.fb_pixel_complete_registration': 'inscriptions',
  'offsite_conversion.fb_pixel_add_to_cart': 'ajouts au panier',
  'offsite_conversion.fb_pixel_initiate_checkout': 'paiements commencés',
  'offsite_conversion.fb_pixel_view_content': 'vues de contenu',
  'offsite_conversion.fb_pixel_search': 'recherches',
  'offsite_conversion.fb_pixel_add_payment_info': 'moyens de paiement ajoutés',
  'offsite_conversion.fb_pixel_custom': 'conversions du site',
  complete_registration: 'inscriptions',
  omni_complete_registration: 'inscriptions',
  onsite_web_lead: 'prospects',
  mobile_app_install: 'installations',
  omni_app_install: 'installations',
}
export function resultatMeta(type: string) {
  const cle = type.replace(/^actions:/, '')
  return RESULTATS[cle] ?? (cle ? cle.replace(/^onsite_conversion\./, '').replace(/_/g, ' ') : 'résultats')
}

// La répétition : combien de fois, en moyenne, une personne touchée a vu la pub. Vide sans personne touchée.
export const repetition = (impressions: number, couverture: number) => (couverture > 0 ? impressions / couverture : null)
// « 2,93 » : deux décimales, virgule.
export const decimal = (n: number) => deuxDecimales(n)
