import { resultatTiktok } from './tiktok-liaison'

// Ce que TikTok écrit en codes, dit en clair : l'objectif d'une campagne, le résultat qui compte pour elle, et où mène
// le lien TikTok d'une campagne du plan.

const OBJECTIFS: Record<string, string> = {
  REACH: 'Couverture',
  RF_REACH: 'Couverture et fréquence',
  VIDEO_VIEWS: 'Vues de vidéo',
  TRAFFIC: 'Trafic',
  ENGAGEMENT: 'Interactions avec la communauté',
  LEAD_GENERATION: 'Prospects',
  WEB_CONVERSIONS: 'Conversions sur le site',
  PRODUCT_SALES: 'Ventes de produits',
  APP_PROMOTION: 'Promotion d’application',
}
export const objectifTiktok = (code: string) => OBJECTIFS[code] ?? (code ? code.toLowerCase().replace(/_/g, ' ') : '')

// Les chiffres cumulés d'une campagne, d'un ad set ou d'une pub de TikTok, dans la devise du compte.
// « dollars » : le dépensé en dollars (le compte est en dollars, ou le compte pub relié a son taux). Vide sinon.
export type TotauxTiktok = {
  depense: number
  dollars: number | null
  impressions: number
  couverture: number
  clics: number
  lectures: number
  vues_2s: number
  vues_6s: number
  jaime: number
  commentaires: number
  partages: number
  visites_profil: number
  conversions: number
}
export type ResultatTiktok = { valeur: number; nom: string; mille: boolean }

// Sans campagne du plan reliée, le résultat suit l'objectif choisi chez TikTok.
const PERFORMANCE_DE_TIKTOK: Record<string, string> = {
  REACH: 'Couverture',
  RF_REACH: 'Couverture',
  VIDEO_VIEWS: 'ThruPlay',
  TRAFFIC: 'Clics sur un lien',
  ENGAGEMENT: 'Visites du profil',
  LEAD_GENERATION: 'Conversions',
  WEB_CONVERSIONS: 'Conversions',
  PRODUCT_SALES: 'Conversions',
  APP_PROMOTION: 'Conversions',
}
// Le résultat d'une ligne de TikTok : celui de l'objectif du plan quand la campagne est reliée (le plan dit la même chose),
// sinon celui de l'objectif de TikTok. Des personnes touchées ou des impressions se comptent pour mille.
export function resultatCampagneTiktok(t: TotauxTiktok, objectifTiktok: string, objectifPlan: string | null): ResultatTiktok | null {
  const objectif = objectifPlan || (PERFORMANCE_DE_TIKTOK[objectifTiktok] ? `TikTok · ${PERFORMANCE_DE_TIKTOK[objectifTiktok]}` : '')
  if (!objectif) return null
  const r = resultatTiktok(objectif, { id: '', compte_id: '', ...t })
  return { ...r, mille: r.nom === 'personnes touchées' || r.nom === 'impressions' }
}
// Le genre de résultat tel que coutParResultat l'attend : pour mille, des personnes ou des impressions.
export const typeCoutTiktok = (r: ResultatTiktok) => (!r.mille ? 'resultat' : r.nom === 'impressions' ? 'impressions' : 'reach')

// Le lien TikTok d'une campagne du plan : à envoyer ou brouillon à publier (page d'envoi), sinon sur TikTok (sa page).
export function lienTiktokDuPlan(c: { id: string; tiktok_campagne_id?: string | null; tiktok_envoyee_le?: string | null; tiktok_publiee_le?: string | null }) {
  if (!c.tiktok_campagne_id) return { label: 'Envoyer à TikTok', href: `/campagnes/envoyer-tiktok/${c.id}` }
  if (c.tiktok_envoyee_le && !c.tiktok_publiee_le) return { label: 'Publier sur TikTok', href: `/campagnes/envoyer-tiktok/${c.id}` }
  return { label: 'Voir dans TikTok', href: `/campagnes/tiktok/${c.tiktok_campagne_id}` }
}
