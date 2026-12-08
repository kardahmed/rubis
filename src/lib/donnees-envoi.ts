import { lienFinal, nomAd, utmAd } from './ads'
import { aujourdhui, joursEntre } from './calculs'
import type { AdAEnvoyer } from './meta-envoi'
import { lireConnexionMeta } from './donnees-meta'
import { derniersTaux, listerPeriodesTaux } from './meta-taux'
import { audiencesDuCompte } from './donnees-audiences'
import { createClient } from './supabase/server'

// Ce qu'il faut pour envoyer une campagne du plan à Meta : la campagne et ses ad sets, son bon de commande,
// le compte de Meta relié à son compte pub de Rubis, les pages données à Rubis, et le taux du jour de la devise du compte.

export type AdDuPlan = { id: string; ordre: number; texte: string; titre: string; lien_type: string; lien_url: string; drive_url: string; meta_media?: import('./types').MediaMeta | null; cta?: string; format?: string; creatif: string; meta_ad_id: string | null }
export type AdSetDuPlan = { id: string; ordre: number; ciblage: string; audience?: unknown; placements?: unknown; budget_usd: number | null; meta_adset_id: string | null; ads: AdDuPlan[] }
export type CampagneDuPlan = {
  id: string
  budget_id: string
  nom: string
  plateforme: string
  objectif: string
  lieu?: string
  zone: string
  compte_id: string
  mode: 'cbo' | 'abo'
  budget_usd: number
  debut: string | null
  fin: string | null
  etat: string
  meta_campagne_id: string | null
  meta_envoyee_le: string | null
  meta_publiee_le: string | null
  meta_page_id: string | null
  // Ce qui a été choisi à l'envoi selon l'objectif (pixel, formulaire, application, catalogue), et l'enchère.
  meta_objet?: import('./meta-envoi').ObjetPromu | null
  enchere?: import('./meta-envoi').Enchere | null
  adsets: AdSetDuPlan[]
}
export type PageEnvoi = { id: string; nom: string; photo: string; instagram: string }
export type ContexteEnvoi = {
  campagne: CampagneDuPlan
  client: { id: string; nom: string }
  budget: { id: string; numero: string | null; facture_numero: string | null; genre: string }
  compte: { id: string; nom: string; devise: string } | null
  // Les pages rattachées à ce client (ou à son agence), avec leur photo et leur compte Instagram relié.
  pages: PageEnvoi[]
  // Les pages rattachées à aucun client : choisies à l'envoi, elles se rattachent à ce client.
  pagesLibres: PageEnvoi[]
  // Le taux vient-il de ma période (sinon du marché du jour) ; le taux du bon de commande et ce que me coûte un dollar, en DA.
  tauxMien: boolean
  tauxBc: number | null
  coutDollar: number | null
  // Ce que vaut une unité de la devise du compte en dollars aujourd'hui : mon taux de la période, sinon le marché.
  valeur: number | null
  // Les jours prévus (du début à la fin, les deux compris), s'il y a une fin prévue.
  jours: number | null
  connecte: boolean
  // Les audiences de ce client sur le compte Meta de la campagne : nom → identifiant.
  audiences: Map<string, string>
}

export async function lireContexteEnvoi(id: string): Promise<ContexteEnvoi | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('campagnes')
    .select('id,budget_id,nom,plateforme,objectif,lieu,zone,compte_id,mode,budget_usd,debut,fin,etat,meta_objet,enchere,meta_campagne_id,meta_envoyee_le,meta_publiee_le,meta_page_id,adsets(id,ordre,ciblage,audience,placements,budget_usd,meta_adset_id,ads(id,ordre,texte,titre,lien_type,lien_url,drive_url,meta_media,cta,format,creatif,meta_ad_id))')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(`Lecture de la campagne : ${error.message}`)
  if (!data) return null
  const campagne = { ...(data as unknown as CampagneDuPlan), budget_usd: Number((data as { budget_usd: number }).budget_usd) }
  campagne.adsets = (campagne.adsets ?? []).map((s) => ({ ...s, budget_usd: s.budget_usd === null ? null : Number(s.budget_usd), ads: [...(s.ads ?? [])].sort((a, b) => a.ordre - b.ordre) })).sort((a, b) => a.ordre - b.ordre)
  const [budget, compte, pages, connexion, profilLu] = await Promise.all([
    supabase.from('budgets').select('id,numero,genre,client_id,taux,factures!budgets_facture_id_fkey(numero)').eq('id', campagne.budget_id).maybeSingle(),
    supabase.from('meta_comptes').select('id,nom,devise').eq('compte_pub_id', campagne.compte_id).eq('lu', true).maybeSingle(),
    supabase.from('meta_pages').select('id,nom,photo,instagram,client_id').eq('donnee', true).order('nom'),
    lireConnexionMeta(),
    supabase.from('profil').select('cout_dollar,taux_dollar').maybeSingle(),
  ])
  if (budget.error) throw new Error(`Lecture du bon de commande : ${budget.error.message}`)
  if (!budget.data) return null
  const brut = budget.data as unknown as { id: string; numero: string | null; genre: string; client_id: string; taux: number | null; factures: { numero: string } | null }
  const b = { ...brut, facture_numero: brut.factures?.numero ?? null }
  const { data: client, error: e2 } = await supabase.from('clients').select('id,nom,agence_id').eq('id', b.client_id).maybeSingle()
  if (e2) throw new Error(`Lecture du client : ${e2.message}`)
  if (!client) return null
  const duCompte = (compte.data as { id: string; nom: string; devise: string } | null) ?? null
  let valeur: number | null = null
  let tauxMien = false
  if (duCompte) {
    if (duCompte.devise === 'USD') valeur = 1
    else {
      const [periodes, marche] = await Promise.all([listerPeriodesTaux(), derniersTaux([duCompte.devise])])
      const aujourdhuiIso = aujourdhui()
      const mienne = periodes.find((p) => p.devise === duCompte.devise && p.depuis <= aujourdhuiIso)
      tauxMien = Boolean(mienne)
      valeur = mienne?.valeur_dollar ?? marche.get(duCompte.devise)?.valeur_dollar ?? null
    }
  }
  const p = profilLu.data as { cout_dollar: number | null; taux_dollar: number | null } | null
  const leClient = client as { id: string; nom: string; agence_id: string | null }
  const sesPages = ((pages.data ?? []) as (PageEnvoi & { client_id: string | null })[]).filter((x) => x.client_id && (x.client_id === leClient.id || x.client_id === leClient.agence_id))
  return {
    campagne,
    client: { id: leClient.id, nom: leClient.nom },
    budget: { id: b.id, numero: b.numero, facture_numero: b.facture_numero, genre: b.genre },
    compte: duCompte,
    pages: sesPages.map(({ id, nom, photo, instagram }) => ({ id, nom, photo, instagram })),
    pagesLibres: ((pages.data ?? []) as (PageEnvoi & { client_id: string | null })[]).filter((x) => !x.client_id).map(({ id, nom, photo, instagram }) => ({ id, nom, photo, instagram })),
    tauxMien,
    tauxBc: brut.taux ? Number(brut.taux) : null,
    coutDollar: p?.cout_dollar ? Number(p.cout_dollar) : p?.taux_dollar ? Number(p.taux_dollar) : null,
    valeur,
    jours: campagne.debut && campagne.fin ? joursEntre(campagne.debut, campagne.fin) + 1 : null,
    connecte: !!connexion,
    audiences: duCompte ? await audiencesDuCompte(duCompte.id, client.id) : new Map(),
  }
}

// Le budget par jour proposé, dans la devise du compte : le budget prévu, réparti sur les jours prévus.
export const budgetParJour = (dollars: number | null, jours: number | null, valeur: number | null) =>
  dollars && jours && jours > 0 && valeur ? Math.round((dollars / jours / valeur) * 100) / 100 : null

// Les ads du plan pas encore créés sur Meta, avec leur nom, leur ad set sur Meta et leur lien final (UTM compris).
export const adsAEnvoyer = (c: CampagneDuPlan): AdAEnvoyer[] =>
  c.adsets.flatMap((s) =>
    s.ads
      .filter((x) => !x.meta_ad_id)
      .map((x) => ({
        id: x.id,
        nom: nomAd(c.nom, s.ordre, x.ordre),
        adsetMeta: s.meta_adset_id,
        texte: x.texte,
        titre: x.titre,
        lien_type: x.lien_type,
        lien_url: x.lien_url,
        lien_final: x.lien_type === 'site' && x.lien_url ? lienFinal(x.lien_url, utmAd(c.plateforme, c.nom, s.ordre, x.ordre)) : x.lien_type === 'autre' ? x.lien_url : '',
        drive_url: x.drive_url,
        meta_media: x.meta_media ?? null,
        creatif: x.creatif,
        cta: x.cta ?? '',
        format: x.format ?? 'unique',
      })),
  )
