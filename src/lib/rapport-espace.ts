import { renderToBuffer } from '@react-pdf/renderer'
import { couvertureDesCampagnes } from './couverture-meta'
import { couvertureTiktokDesCampagnes } from './couverture-tiktok'
import { periodeAnalyse } from './donnees-rapport-analyse'
import type { MesAds } from './espace-client'
import { documentRapport } from './pdf-rapport'
import type { Periode } from './periodes'
import { chiffresRapport, construireRapport, direPeriode, type Rattachee } from './rapport'
import { lireTexte } from './rapport-analyse-base'
import { createClient } from './supabase/server'

// Le rapport téléchargé depuis l'espace (maquettes validées par Ahmad le 27/12/2026) : le même PDF que celui de la fiche,
// pour un particulier, une entreprise (une société de son groupe, ou toutes) et une agence (un de ses clients, depuis sa page).

// Une société du rapport, telle que la base la rend : ses campagnes de Meta rattachées et son analyse validée.
export type SocieteRapport = {
  id: string
  nom: string
  rattachees: Rattachee[] | null
  analyse: { du: string | null; au: string; valide_le: string; texte: unknown } | null
}

// Ce que l'espace ne lit pas déjà (fonction espace_rapport, migration 20261228010000). « periode » vide : la dernière analyse
// validée de chaque société, quelle que soit sa période. Tant que la base n'a pas la fonction : rien, et le rapport sort sans
// les campagnes rattachées ni l'analyse.
export async function lireSocietesRapport(societe: string | null, periode: Periode | null): Promise<SocieteRapport[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_rapport', { p_societe: societe, p_du: periode?.depuis ?? null, p_au: periode?.jusqua ?? null })
  if (error) {
    if (!/espace_rapport|PGRST202|42883/.test(`${error.code} ${error.message}`)) console.warn(`[rapport espace] ${error.message}`)
    return []
  }
  const lues = (data as { societes?: unknown } | null)?.societes
  return Array.isArray(lues) ? (lues as SocieteRapport[]) : []
}

type DemandeRapport = {
  // Le nom en tête du rapport : la société, le groupe (toutes ses sociétés) ou le client de l'agence.
  client: string
  // Le nom à droite et en bas de chaque page : le mien, ou celui de l'agence qui télécharge le rapport de son client.
  agence: string
  logo?: string
  bc: boolean
  // Ses Ads, déjà réduites à la société choisie.
  ads: MesAds
  // La société choisie (rien : toutes celles de son groupe).
  societe: string | null
  periode: Periode
  jour: string
}

export async function pdfRapportEspace(d: DemandeRapport): Promise<Response> {
  const societes = await lireSocietesRapport(d.societe, d.periode)
  const rattachees = societes.flatMap((s) => s.rattachees ?? [])
  const ads = construireRapport(d.ads, rattachees, d.periode, d.jour)
  const ids = ads.campagnes.map((c) => c.id)
  const [meta, tiktok] = await Promise.all([couvertureDesCampagnes(ids), couvertureTiktokDesCampagnes(ids)])
  const texte = direPeriode(d.periode, d.jour)
  const analyses = societes.flatMap((s) => (s.analyse?.texte ? [{ client: societes.length > 1 ? s.nom : d.client, texte: lireTexte(s.analyse.texte), periode: periodeAnalyse({ du: s.analyse.du ?? null, au: String(s.analyse.au) }) }] : []))
  const pdf = await renderToBuffer(
    documentRapport({ client: d.client, periode: texte, agence: d.agence, logo: d.logo, chiffres: chiffresRapport(ads, d.bc), ads, jour: d.jour, ensembles: { meta, tiktok }, analyses }),
  )
  return reponseRapport(pdf, `Rapport ${d.client} ${texte}`)
}

// Le PDF, ouvert dans le navigateur, sous un nom lisible (« Rapport SARL BENZAMIA PROMOTION du 1er au 27 décembre 2026.pdf »).
export function reponseRapport(pdf: Uint8Array | Buffer, titre: string): Response {
  const nom = titre.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim()
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${nom.normalize('NFD').replace(/[^\x20-\x7e]/g, '')}.pdf"; filename*=UTF-8''${encodeURIComponent(nom)}.pdf`,
      'Cache-Control': 'private, no-store',
    },
  })
}
