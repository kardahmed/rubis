import { lienFinal, nomAd, utmAd } from './ads'
import { aujourdhui, joursEntre } from './calculs'
import { lireConnexionTiktok } from './donnees-tiktok'
import { derniersTaux, listerPeriodesTaux } from './meta-taux'
import { createClient } from './supabase/server'
import type { AdTiktokAEnvoyer } from './tiktok-envoi'

// Ce qu'il faut pour envoyer une campagne du plan à TikTok : la campagne et ses ad sets, son bon de commande, le compte
// de TikTok relié à son compte pub de Rubis, les comptes TikTok déjà choisis pour ce client, et le taux du jour de la devise.

export type AdDuPlanTiktok = { id: string; ordre: number; texte: string; titre: string; lien_type: string; lien_url: string; drive_url: string; meta_media?: unknown; cta?: string; format?: string; creatif: string; tiktok_ad_id: string | null }
export type AdSetDuPlanTiktok = { id: string; ordre: number; ciblage: string; audience?: unknown; placements?: unknown; budget_usd: number | null; tiktok_adgroup_id: string | null; ads: AdDuPlanTiktok[] }
export type CampagneDuPlanTiktok = {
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
  tiktok_campagne_id: string | null
  tiktok_envoyee_le: string | null
  tiktok_publiee_le: string | null
  tiktok_identite: string | null
  tiktok_identite_genre: string | null
  tiktok_identite_bc: string | null
  // L'enchère choisie à l'envoi (colonne partagée avec Meta, lue avec lireEnchereTiktok).
  enchere?: unknown
  adsets: AdSetDuPlanTiktok[]
}
// Un compte TikTok déjà choisi à un envoi, et le client pour qui il a servi.
export type IdentiteRattachee = { id: string; genre: string; nom: string; photo: string; bc_id: string; client_id: string | null }
export type ContexteEnvoiTiktok = {
  campagne: CampagneDuPlanTiktok
  client: { id: string; nom: string }
  budget: { id: string; numero: string | null; facture_numero: string | null; genre: string }
  compte: { id: string; nom: string; devise: string; bc_id: string } | null
  // Les comptes TikTok rattachés à ce client (ou à son agence) sur ce compte pub, et ceux rattachés à d'autres clients.
  duClient: IdentiteRattachee[]
  autresClients: Set<string>
  tauxMien: boolean
  tauxBc: number | null
  coutDollar: number | null
  valeur: number | null
  jours: number | null
  connecte: boolean
}

export async function lireContexteEnvoiTiktok(id: string): Promise<ContexteEnvoiTiktok | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('campagnes')
    .select(
      'id,budget_id,nom,plateforme,objectif,lieu,zone,compte_id,mode,budget_usd,debut,fin,etat,enchere,tiktok_campagne_id,tiktok_envoyee_le,tiktok_publiee_le,tiktok_identite,tiktok_identite_genre,tiktok_identite_bc,adsets(id,ordre,ciblage,audience,placements,budget_usd,tiktok_adgroup_id,ads(id,ordre,texte,titre,lien_type,lien_url,drive_url,meta_media,cta,format,creatif,tiktok_ad_id))',
    )
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(`Lecture de la campagne : ${error.message}`)
  if (!data) return null
  const campagne = { ...(data as unknown as CampagneDuPlanTiktok), budget_usd: Number((data as { budget_usd: number }).budget_usd) }
  campagne.adsets = (campagne.adsets ?? []).map((s) => ({ ...s, budget_usd: s.budget_usd === null ? null : Number(s.budget_usd), ads: [...(s.ads ?? [])].sort((a, b) => a.ordre - b.ordre) })).sort((a, b) => a.ordre - b.ordre)
  const [budget, compte, connexion, profilLu] = await Promise.all([
    supabase.from('budgets').select('id,numero,genre,client_id,taux,factures!budgets_facture_id_fkey(numero)').eq('id', campagne.budget_id).maybeSingle(),
    supabase.from('tiktok_comptes').select('id,nom,devise,bc_id').eq('compte_pub_id', campagne.compte_id).eq('lu', true).maybeSingle(),
    lireConnexionTiktok(),
    supabase.from('profil').select('cout_dollar,taux_dollar').maybeSingle(),
  ])
  if (budget.error) throw new Error(`Lecture du bon de commande : ${budget.error.message}`)
  if (!budget.data) return null
  const brut = budget.data as unknown as { id: string; numero: string | null; genre: string; client_id: string; taux: number | null; factures: { numero: string } | null }
  const { data: client, error: e2 } = await supabase.from('clients').select('id,nom,agence_id').eq('id', brut.client_id).maybeSingle()
  if (e2) throw new Error(`Lecture du client : ${e2.message}`)
  if (!client) return null
  const leClient = client as { id: string; nom: string; agence_id: string | null }
  const duCompte = (compte.data as { id: string; nom: string; devise: string; bc_id: string } | null) ?? null
  let valeur: number | null = null
  let tauxMien = false
  if (duCompte) {
    if (duCompte.devise === 'USD') valeur = 1
    else {
      const [periodes, marche] = await Promise.all([listerPeriodesTaux(), derniersTaux([duCompte.devise])])
      const jour = aujourdhui()
      const mienne = periodes.find((p) => p.devise === duCompte.devise && p.depuis <= jour)
      tauxMien = Boolean(mienne)
      valeur = mienne?.valeur_dollar ?? marche.get(duCompte.devise)?.valeur_dollar ?? null
    }
  }
  let identites: IdentiteRattachee[] = []
  if (duCompte) {
    const { data: lues, error: e3 } = await supabase.from('tiktok_identites').select('id,genre,nom,photo,bc_id,client_id').eq('compte_id', duCompte.id)
    if (e3) throw new Error(`Lecture des comptes TikTok choisis : ${e3.message}`)
    identites = (lues ?? []) as IdentiteRattachee[]
  }
  const siens = (x: IdentiteRattachee) => !!x.client_id && (x.client_id === leClient.id || x.client_id === leClient.agence_id)
  const p = profilLu.data as { cout_dollar: number | null; taux_dollar: number | null } | null
  return {
    campagne,
    client: { id: leClient.id, nom: leClient.nom },
    budget: { id: brut.id, numero: brut.numero, facture_numero: brut.factures?.numero ?? null, genre: brut.genre },
    compte: duCompte,
    duClient: identites.filter(siens),
    autresClients: new Set(identites.filter((x) => x.client_id && !siens(x)).map((x) => x.id)),
    tauxMien,
    tauxBc: brut.taux ? Number(brut.taux) : null,
    coutDollar: p?.cout_dollar ? Number(p.cout_dollar) : p?.taux_dollar ? Number(p.taux_dollar) : null,
    valeur,
    jours: campagne.debut && campagne.fin ? joursEntre(campagne.debut, campagne.fin) + 1 : null,
    connecte: !!connexion,
  }
}

// Les ads du plan pas encore créés sur TikTok, avec leur nom, leur ad set sur TikTok et leur lien final (UTM compris).
export const adsAEnvoyerTiktok = (c: CampagneDuPlanTiktok): AdTiktokAEnvoyer[] =>
  c.adsets.flatMap((s) =>
    s.ads
      .filter((x) => !x.tiktok_ad_id)
      .map((x) => ({
        id: x.id,
        nom: nomAd(c.nom, s.ordre, x.ordre),
        adgroup: s.tiktok_adgroup_id,
        texte: x.texte,
        lien_type: x.lien_type,
        lien_url: x.lien_url,
        lien_final: x.lien_type === 'site' && x.lien_url ? lienFinal(x.lien_url, utmAd(c.plateforme, c.nom, s.ordre, x.ordre)) : x.lien_type === 'autre' ? x.lien_url : '',
        drive_url: x.drive_url,
        meta_media: Boolean(x.meta_media),
        creatif: x.creatif,
        cta: x.cta ?? '',
        format: x.format ?? 'unique',
      })),
  )
