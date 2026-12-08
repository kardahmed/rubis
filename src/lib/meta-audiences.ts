import { createHash } from 'node:crypto'
import { appelerMeta, ErreurMeta, toutMeta } from './meta-api'
import { CODES_PAYS } from './meta-envoi'
import { GENRES, type AudienceMeta } from './meta'
import { WILAYAS } from './ads'

// Les audiences d'un compte Meta : les lire, en créer, et reprendre une audience enregistrée comme ciblage de Rubis.
// Meta ne laisse pas une autre application créer d'audience enregistrée : Rubis les lit seulement.

export type TypeAudience = 'site' | 'interactions' | 'liste' | 'similaire' | 'autre'
export const TYPES_AUDIENCE: Record<TypeAudience, string> = { site: 'Visiteurs du site', interactions: 'Interactions', liste: 'Liste de clients', similaire: 'Similaire', autre: 'Autre' }
const TYPE_DE: Record<string, TypeAudience> = { WEBSITE: 'site', ENGAGEMENT: 'interactions', CUSTOM: 'liste', LOOKALIKE: 'similaire' }

type AudienceLue = { id: string; name?: string; subtype?: string; approximate_count_lower_bound?: number; approximate_count_upper_bound?: number; operation_status?: { code?: number; description?: string }; time_updated?: number; delete_time?: number }

// Les audiences personnalisées et similaires d'un compte, prêtes à ranger.
export async function lireAudiencesMeta(jeton: string, compte: string) {
  const lues = await toutMeta<AudienceLue>(
    `act_${compte}/customaudiences`,
    { fields: 'id,name,subtype,approximate_count_lower_bound,approximate_count_upper_bound,operation_status,time_updated,delete_time', limit: 200 },
    jeton,
    5000,
  )
  return lues
    .filter((a) => /^\d+$/.test(a.id) && !a.delete_time)
    .map((a) => ({
      id: a.id,
      compte_id: compte,
      nom: (a.name ?? '').slice(0, 300),
      type: TYPE_DE[a.subtype ?? ''] ?? 'autre',
      sous_type: (a.subtype ?? '').slice(0, 60),
      taille_basse: a.approximate_count_lower_bound && a.approximate_count_lower_bound > 0 ? a.approximate_count_lower_bound : null,
      taille_haute: a.approximate_count_upper_bound && a.approximate_count_upper_bound > 0 ? a.approximate_count_upper_bound : null,
      etat: (a.operation_status?.description ?? '').slice(0, 300),
      // 200 : prête ; 300 à 400 : en cours de remplissage, mais utilisable ; le reste : à voir dans Meta.
      pret: !a.operation_status?.code || a.operation_status.code === 200 || (a.operation_status.code >= 300 && a.operation_status.code < 500),
      maj_le: a.time_updated ? new Date(a.time_updated * 1000).toISOString() : null,
    }))
}

type EnregistreeLue = { id: string; name?: string; targeting?: Record<string, unknown> }
export async function lireEnregistreesMeta(jeton: string, compte: string) {
  const lues = await toutMeta<EnregistreeLue>(`act_${compte}/saved_audiences`, { fields: 'id,name,targeting', limit: 200 }, jeton, 2000)
  return lues.filter((a) => /^\d+$/.test(a.id)).map((a) => ({ id: a.id, compte_id: compte, nom: (a.name ?? '').slice(0, 300), ciblage: a.targeting ?? {} }))
}

// Les pixels d'un compte, pour une audience de visiteurs du site.
export async function lirePixelsMeta(jeton: string, compte: string) {
  return (await toutMeta<{ id: string; name?: string }>(`act_${compte}/adspixels`, { fields: 'id,name', limit: 100 }, jeton, 200)).filter((p) => /^\d+$/.test(p.id)).map((p) => ({ id: p.id, nom: p.name ?? p.id }))
}

// Le compte Instagram professionnel d'une page, s'il y en a un.
export async function instagramDe(jeton: string, page: string) {
  const r = await appelerMeta<{ instagram_business_account?: { id?: string } }>(page, { fields: 'instagram_business_account' }, { jeton })
  return r.instagram_business_account?.id ?? null
}

const JOUR = 86400
const regle = (source: { id: string; type: string }, jours: number, filtres: { field: string; operator: string; value: string }[]) =>
  JSON.stringify({ inclusions: { operator: 'or', rules: [{ event_sources: [source], retention_seconds: jours * JOUR, filter: { operator: 'and', filters: filtres } }] } })

export type Creation =
  | { type: 'site'; nom: string; pixel: string; qui: 'tout' | 'page' | 'evenement'; valeur: string; jours: number }
  | { type: 'interactions'; nom: string; source: 'page' | 'instagram'; page: string; jours: number }
  | { type: 'liste'; nom: string; lignes: string[] }
  | { type: 'similaire'; nom: string; origine: string; pourcent: number; pays: string }
  | { type: 'video'; nom: string; videos: string[]; evenement: string; jours: number }

// Un numéro au format international sans « + » (213… pour l'Algérie), ou un e-mail en minuscules, puis chiffré (SHA-256) :
// Meta ne reçoit jamais le numéro ou l'e-mail en clair, et Rubis ne garde pas le fichier.
const hache = (v: string) => createHash('sha256').update(v).digest('hex')
export function lireLigneClient(brut: string): { email: string; tel: string } | null {
  const v = brut.trim()
  if (!v) return null
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { email: hache(v.toLowerCase()), tel: '' }
  let n = v.replace(/[^\d+]/g, '')
  if (n.startsWith('+')) n = n.slice(1)
  else if (n.startsWith('00')) n = n.slice(2)
  else if (/^0[5-7]\d{8}$/.test(n)) n = `213${n.slice(1)}`
  else if (/^[5-7]\d{8}$/.test(n)) n = `213${n}`
  return /^\d{8,15}$/.test(n) ? { email: '', tel: hache(n) } : null
}

// Crée l'audience chez Meta. Une liste de clients se crée vide, puis reçoit ses lignes chiffrées par paquets.
export async function creerAudienceMeta(jeton: string, compte: string, c: Creation): Promise<string> {
  const poste = (params: Record<string, string>) => appelerMeta<{ id: string }>(`act_${compte}/customaudiences`, params, { jeton, methode: 'POST', corps: true })
  if (c.type === 'site') {
    const filtres =
      c.qui === 'evenement' ? [{ field: 'event', operator: 'eq', value: c.valeur }] : [{ field: 'url', operator: 'i_contains', value: c.qui === 'page' ? c.valeur : '' }]
    return (await poste({ name: c.nom, rule: regle({ id: c.pixel, type: 'pixel' }, Math.min(180, c.jours), filtres), prefill: 'true' })).id
  }
  if (c.type === 'interactions') {
    let source = { id: c.page, type: 'page' }
    let evenement = 'page_engaged'
    if (c.source === 'instagram') {
      const ig = await instagramDe(jeton, c.page)
      if (!ig) throw new ErreurMeta('Cette page n’a pas de compte Instagram professionnel relié.', 0, 0, 'autre')
      source = { id: ig, type: 'ig_business' }
      evenement = 'ig_business_profile_all'
    }
    return (await poste({ name: c.nom, rule: regle(source, Math.min(365, c.jours), [{ field: 'event', operator: 'eq', value: evenement }]), prefill: 'true' })).id
  }
  // Personnes qui ont regardé une ou plusieurs vidéos du compte (3 s, ThruPlay, ou une part de la vidéo).
  if (c.type === 'video') {
    const rule = JSON.stringify({
      inclusions: { operator: 'or', rules: [{ event_sources: c.videos.map((id) => ({ id, type: 'video' })), retention_seconds: Math.min(365, c.jours) * JOUR, filter: { operator: 'and', filters: [{ field: 'event', operator: 'eq', value: c.evenement }] } }] },
    })
    return (await poste({ name: c.nom, rule, prefill: 'true' })).id
  }
  if (c.type === 'similaire') {
    return (await poste({ name: c.nom, subtype: 'LOOKALIKE', origin_audience_id: c.origine, lookalike_spec: JSON.stringify({ ratio: c.pourcent / 100, country: c.pays }) })).id
  }
  const lignes = c.lignes.map(lireLigneClient).filter((x): x is { email: string; tel: string } => x !== null)
  if (lignes.length === 0) throw new ErreurMeta('Le fichier ne contient aucun numéro ni e-mail lisible.', 0, 0, 'autre')
  const id = (await poste({ name: c.nom, subtype: 'CUSTOM', customer_file_source: 'USER_PROVIDED_ONLY', description: 'Créée depuis Rubis' })).id
  for (let i = 0; i < lignes.length; i += 5000) {
    const paquet = lignes.slice(i, i + 5000)
    await appelerMeta(`${id}/users`, { payload: JSON.stringify({ schema: ['EMAIL', 'PHONE'], data: paquet.map((l) => [l.email, l.tel]) }) }, { jeton, methode: 'POST', corps: true, attente: 120000 })
  }
  return id
}

// Une audience enregistrée de Meta, reprise comme ciblage de Rubis : ce que Rubis sait lire, le reste est laissé de côté.
const PAYS_DE = Object.fromEntries(Object.entries(CODES_PAYS).map(([nom, code]) => [code, nom]))
export function ciblageDepuisMeta(t: Record<string, unknown>): AudienceMeta {
  const liste = (v: unknown) => (Array.isArray(v) ? v : []) as Record<string, unknown>[]
  const nomDe = (x: Record<string, unknown>) => String(x.name ?? '').replace(/ (Province|Wilaya)$/i, '').trim()
  const geo = (t.geo_locations ?? {}) as Record<string, unknown>
  const lieux = [
    ...(Array.isArray(geo.countries) ? (geo.countries as string[]).map((c) => (c === 'DZ' ? 'Algérie' : PAYS_DE[c] ?? '')).filter(Boolean) : []),
    ...liste(geo.regions).map(nomDe).filter((n) => (WILAYAS as readonly string[]).includes(n)),
  ]
  const genres = Array.isArray(t.genders) ? (t.genders as number[]) : []
  const age_de = Number(t.age_min) >= 18 && Number(t.age_min) <= 65 ? Number(t.age_min) : 18
  const age_a = Number(t.age_max) >= age_de && Number(t.age_max) <= 65 ? Number(t.age_max) : 65
  const flex = liste(t.flexible_spec)
  const auto = (t.targeting_automation ?? {}) as Record<string, unknown>
  return {
    advantage: auto.advantage_audience === 1,
    lieux: [...new Set(lieux)].join(', '),
    age_min: 18,
    langues: [],
    exclues: liste(t.excluded_custom_audiences).map((x) => String(x.name ?? '')).filter(Boolean).slice(0, 30),
    age_de,
    age_a,
    genre: genres.length === 1 ? (genres[0] === 1 ? 'hommes' : 'femmes') : GENRES[0][0],
    interets: [...liste(t.interests), ...flex.flatMap((f) => liste(f.interests))].map((x) => String(x.name ?? '')).filter(Boolean).slice(0, 30),
    audiences: liste(t.custom_audiences).map((x) => String(x.name ?? '')).filter(Boolean).slice(0, 30),
  }
}

// Ce qu'une personne a fait sur une vidéo pour entrer dans l'audience.
export const EVENEMENTS_VIDEO: [string, string][] = [
  ['video_watched', 'A regardé au moins 3 secondes'],
  ['video_completed', 'ThruPlay (15 s, ou la vidéo entière si plus courte)'],
  ['video_view_25_percent', 'A regardé au moins 25 %'],
  ['video_view_50_percent', 'A regardé au moins 50 %'],
  ['video_view_75_percent', 'A regardé au moins 75 %'],
  ['video_view_95_percent', 'A regardé au moins 95 %'],
]
