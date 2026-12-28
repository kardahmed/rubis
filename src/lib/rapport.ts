import type { Chiffre } from '@/components/ui'
import { objectifDeMeta } from './ads'
import { partDe } from './budgets'
import { aujourdhui, dateFr } from './calculs'
import { lireAdsDuClient, nomBudgetClient, versAds, type CampagneClient, type MesAds } from './espace-client'
import { da } from './format'
import { periodeDe, type Periode } from './periodes'
import { createClient } from './supabase/server'

// Le rapport d'un client (onglet « Rapport » de sa fiche, maquette validée le 17/12/2026) : ce que montre sa vue client,
// limité aux campagnes de la période, plus ses campagnes de Meta rattachées sans bon de commande. Les chiffres sont ceux
// des campagnes à ce jour.

export type Rattachee = {
  id: string
  nom: string
  objectif_meta: string
  resultat_type: string | null
  etat_meta: string
  debut: string | null
  fin: string | null
  resultat: number | string | null
  mesures: Record<string, number | string | null> | null
}

// Le jour à Alger d'une date de Meta.
const ALGER = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Africa/Algiers', year: 'numeric', month: '2-digit', day: '2-digit' })
const jourAlger = (t: string | null) => (t ? ALGER.format(new Date(t)) : null)

function versCampagne(m: Rattachee, i: number, jour: string): CampagneClient {
  const fin = jourAlger(m.fin)
  const etat: CampagneClient['etat'] = ['DELETED', 'ARCHIVED'].includes(m.etat_meta) || (fin !== null && fin < jour) ? 'terminee' : m.etat_meta === 'ACTIVE' ? 'encours' : 'pause'
  return {
    id: m.id,
    budget_id: '',
    ordre: 1000 + i,
    nom: m.nom,
    plateforme: 'Meta',
    objectif: objectifDeMeta(m.objectif_meta, m.resultat_type).nom,
    zone: '',
    etat,
    debut: jourAlger(m.debut),
    fin,
    budget_da: 0,
    consomme_da: 0,
    objectif_calcule: 0,
    resultat: Number(m.resultat) || 0,
    adsets: null,
    mesures: m.mesures,
  }
}

// Le rapport d'une période : les campagnes qui tournent au moins un jour dedans, et leurs budgets.
export function construireRapport(ads: MesAds, brutes: Rattachee[] | null, periode: Periode, jour = aujourdhui()): MesAds {
  const dans = (c: CampagneClient) => c.etat !== 'alancer' && (!periode.depuis || ((c.debut ?? '') <= periode.jusqua && (c.fin ?? jour) >= periode.depuis))
  // Une rattachée qui n'a jamais rien donné n'a rien à dire.
  const parle = (c: CampagneClient) => c.resultat > 0 || Object.values(c.mesures ?? {}).some((v) => Number(v) > 0)
  const rattachees = (brutes ?? []).map((m, i) => versCampagne(m, i, jour)).filter((c) => dans(c) && parle(c))
  const campagnes = [...ads.campagnes.filter(dans), ...rattachees]
  return { ...ads, campagnes, budgets: ads.budgets.filter((b) => campagnes.some((c) => c.budget_id === b.id)) }
}

export async function lireRapport(client: string, periode: Periode, jour = aujourdhui()): Promise<MesAds> {
  const supabase = await createClient()
  const [ads, { data, error }] = await Promise.all([lireAdsDuClient(client), supabase.rpc('rapport_rattachees', { p_client: client })])
  if (error) throw new Error(`Lecture du rapport : ${error.message}`)
  return construireRapport(ads, data as Rattachee[] | null, periode, jour)
}

export type RapportPublic = { client: string; bc: boolean; agence: string; periode: Periode; ads: MesAds }

// Le rapport ouvert par son lien, sans compte : rien sans la bonne empreinte. La période est celle du lien.
export async function lireRapportPublic(empreinte: string, jour = aujourdhui()): Promise<RapportPublic | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('rapport_public', { p_empreinte: empreinte })
  if (error) throw new Error(`Lecture du rapport : ${error.message}`)
  const lu = data as { client: string; budget_ads: string; agence: string | null; du: string | null; au: string; ads: unknown; rattachees: Rattachee[] | null } | null
  if (!lu) return null
  const periode = lu.du ? periodeDe('dates', lu.du, lu.au, jour) : { ...periodeDe('max', undefined, undefined, jour), jusqua: lu.au }
  return { client: lu.client, bc: lu.budget_ads === 'bc', agence: lu.agence ?? '', periode, ads: construireRapport(versAds(lu.ads), lu.rattachees, periode, jour) }
}

// Son numéro pour WhatsApp : chiffres seulement, indicatif de l'Algérie pour un numéro local (0550 12 34 56 → 213550123456).
export function numeroWhatsApp(telephone: string): string {
  const brut = telephone.trim()
  let n = brut.replace(/\D/g, '')
  if (brut.startsWith('+')) return n.length >= 8 ? n : ''
  if (n.startsWith('00')) n = n.slice(2)
  else if (n.startsWith('0') && n.length === 10) n = `213${n.slice(1)}`
  return n.length >= 8 ? n : ''
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const enLettres = (d: string, annee: boolean) => {
  const [a, m, j] = d.split('-').map(Number)
  return `${j === 1 ? '1er' : j} ${MOIS[m - 1]}${annee ? ` ${a}` : ''}`
}

// « du 1er janvier au 31 mai 2026 », « le 3 mars 2026 », « jusqu'au 17 décembre 2026 ».
export function direPeriode(p: Periode, jour = aujourdhui()): string {
  if (!p.depuis) return `jusqu’au ${enLettres(jour, true)}`
  if (p.depuis === p.jusqua) return `le ${enLettres(p.depuis, true)}`
  return `du ${enLettres(p.depuis, p.depuis.slice(0, 4) !== p.jusqua.slice(0, 4))} au ${enLettres(p.jusqua, true)}`
}

// Les trois chiffres du rapport : les budgets de la période. Rien sans budget (campagnes rattachées seulement).
export function chiffresRapport(ads: MesAds, bc: boolean): Chiffre[] | null {
  const n = ads.budgets.length
  if (n === 0) return null
  const total = ads.budgets.reduce((s, b) => s + b.budget, 0)
  const consomme = ads.budgets.reduce((s, b) => s + b.consomme, 0)
  const paye = ads.budgets.flatMap((b) => (b.paye_le ? [b.paye_le] : [])).sort().at(-1)
  return [
    { label: 'Budget disponible', valeur: da(Math.max(0, total - consomme)), note: `sur ${da(total)}${bc ? '' : ' payés'}` },
    { label: 'Budget consommé', valeur: da(consomme), note: `${partDe(consomme, total) || '0\u00A0%'} du budget` },
    bc
      ? { label: n > 1 ? 'Bons de commande' : 'Bon de commande', valeur: da(total), note: ads.budgets.map(nomBudgetClient).join(', ') }
      : { label: 'Budget payé', valeur: da(total), note: paye ? `Paiement reçu le ${dateFr(paye)}` : `${n} budget${n > 1 ? 's' : ''}` },
  ]
}
