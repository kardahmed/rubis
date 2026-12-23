import { headers } from 'next/headers'
import { ErreurTiktok, propreTiktok, type CompteTiktokLu } from './tiktok-api'
import { chiffrerTiktok, dechiffrerTiktok } from './tiktok-cle'
import { adminClient } from './supabase/admin'
import { createClient } from './supabase/server'

// La connexion de Rubis à TikTok, côté base. Les lectures de la page passent par le compte connecté (la base ne rend que mes
// lignes). Les écritures passent par la clé secrète du serveur, toujours pour la personne dont la session vient d'être vérifiée.

export type ConnexionTiktok = { nom: string; portees: string[]; connecte_le: string; liste_lue_le: string | null }
export type CompteTiktok = {
  id: string
  nom: string
  devise: string
  fuseau: string
  etat: string
  bc_id: string
  bc_nom: string
  lu: boolean
  compte_pub_id: string | null
  donne: boolean
  lu_le: string | null
  historique_jusqua: string | null
  historique_fini: boolean
}

// L'état d'un compte pub chez TikTok, dit simplement. « lisible » : Rubis peut le lire.
type Ton = 'ok' | 'attention' | 'alerte' | 'discret'
const ETATS: Record<string, { label: string; ton: Ton; lisible: boolean }> = {
  STATUS_ENABLE: { label: 'Actif', ton: 'ok', lisible: true },
  STATUS_DISABLE: { label: 'Désactivé', ton: 'alerte', lisible: false },
  STATUS_PENDING_CONFIRM: { label: 'En vérification', ton: 'attention', lisible: true },
  STATUS_PENDING_VERIFIED: { label: 'En vérification', ton: 'attention', lisible: true },
  STATUS_CONFIRM_FAIL: { label: 'Refusé par TikTok', ton: 'alerte', lisible: true },
  STATUS_CONFIRM_FAIL_END: { label: 'Refusé par TikTok', ton: 'alerte', lisible: true },
  STATUS_LIMIT: { label: 'Limité par TikTok', ton: 'attention', lisible: true },
  STATUS_WAIT_FOR_BPM_AUDIT: { label: 'En vérification', ton: 'attention', lisible: true },
  STATUS_WAIT_FOR_PUBLIC_AUTH: { label: 'En vérification', ton: 'attention', lisible: true },
  STATUS_SELF_SERVICE_UNAUDITED: { label: 'En vérification', ton: 'attention', lisible: true },
  STATUS_CONTRACT_PENDING: { label: 'Contrat en attente', ton: 'attention', lisible: true },
}
export const etatCompteTiktok = (etat: string) => ETATS[etat] ?? { label: etat ? 'Autre état' : 'État inconnu', ton: 'discret' as Ton, lisible: true }

export async function lireConnexionTiktok(): Promise<ConnexionTiktok | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('tiktok_connexions').select('nom,portees,connecte_le,liste_lue_le').maybeSingle()
  if (error) throw new Error(`Lecture de la connexion TikTok : ${error.message}`)
  return (data as ConnexionTiktok | null) ?? null
}

export async function listerComptesTiktok(): Promise<CompteTiktok[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('tiktok_comptes').select('id,nom,devise,fuseau,etat,bc_id,bc_nom,lu,compte_pub_id,donne,lu_le,historique_jusqua,historique_fini').order('nom')
  if (error) throw new Error(`Lecture des comptes pub de TikTok : ${error.message}`)
  return data as CompteTiktok[]
}

export type EchecTiktok = { id: number; compte_id: string; quoi: string; debut: string; etat: string; message: string }
export type EtatLectureTiktok = { campagnes: number; adgroups: number; ads: number; jours: number; derniere: { debut: string } | null; echecs: EchecTiktok[] }

// Où en est la lecture : ce qui est déjà dans Rubis, la dernière étape, et ce qui n'a pas abouti depuis deux jours.
export async function lireEtatLectureTiktok(): Promise<EtatLectureTiktok> {
  const supabase = await createClient()
  const compter = async (table: string) => {
    const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true })
    if (error) throw new Error(`Lecture de ${table} : ${error.message}`)
    return count ?? 0
  }
  const depuis = new Date(Date.now() - 48 * 3600_000).toISOString()
  const [campagnes, adgroups, ads, jours, derniere, echecs] = await Promise.all([
    compter('tiktok_campagnes'),
    compter('tiktok_adgroups'),
    compter('tiktok_ads'),
    compter('tiktok_jours'),
    supabase.from('tiktok_lectures').select('debut').eq('etat', 'ok').order('debut', { ascending: false }).limit(1),
    supabase.from('tiktok_lectures').select('id,compte_id,quoi,debut,etat,message').neq('etat', 'ok').gte('debut', depuis).order('debut', { ascending: false }).limit(20),
  ])
  return { campagnes, adgroups, ads, jours, derniere: ((derniere.data ?? [])[0] as { debut: string } | undefined) ?? null, echecs: (echecs.data ?? []) as EchecTiktok[] }
}

// Les campagnes TikTok entrées à la main dans les plans (sans lien vers TikTok) : celles qui attendent d'être reliées,
// et les clients à qui elles appartiennent.
export async function campagnesARelierTiktok(): Promise<{ n: number; clients: string[] }> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('campagnes').select('budget_id').eq('plateforme', 'TikTok').is('tiktok_campagne_id', null)
  if (error || !data?.length) return { n: 0, clients: [] }
  const budgets = [...new Set((data as { budget_id: string }[]).map((x) => x.budget_id))]
  const { data: b } = await supabase.from('budgets').select('client_id').in('id', budgets)
  const ids = [...new Set(((b ?? []) as { client_id: string }[]).map((x) => x.client_id))]
  const { data: c } = ids.length ? await supabase.from('clients').select('nom').in('id', ids) : { data: [] }
  return { n: data.length, clients: ((c ?? []) as { nom: string }[]).map((x) => x.nom).sort() }
}

// L'adresse de retour de la fenêtre de TikTok, celle que l'application « Rubis » connaît.
export async function adresseRetourTiktok() {
  const entetes = await headers()
  const hote = entetes.get('x-forwarded-host') ?? entetes.get('host') ?? ''
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(hote)
  return `${local ? 'http' : 'https'}://${hote}/api/tiktok/retour`
}

// ---------- Écritures du serveur ----------

export async function enregistrerConnexionTiktok(moi: string, c: { nom: string; portees: string[] }, jeton: string) {
  const admin = adminClient()
  const maintenant = new Date().toISOString()
  const { error: e1 } = await admin.from('tiktok_jetons').upsert({ user_id: moi, jeton: chiffrerTiktok(jeton), cree_le: maintenant }, { onConflict: 'user_id' })
  if (e1) throw new Error(`Enregistrement du jeton TikTok : ${e1.message}`)
  const { error: e2 } = await admin.from('tiktok_connexions').upsert({ user_id: moi, ...c, connecte_le: maintenant }, { onConflict: 'user_id' })
  if (e2) throw new Error(`Enregistrement de la connexion TikTok : ${e2.message}`)
}

// Range la liste rendue par TikTok. Ce que j'ai coché ou relié reste en place ; ce que TikTok ne donne plus est marqué.
export async function rangerListeTiktok(moi: string, comptes: CompteTiktokLu[]) {
  const admin = adminClient()
  const maintenant = new Date().toISOString()
  if (comptes.length) {
    const { error } = await admin.from('tiktok_comptes').upsert(
      comptes.map((c) => ({ user_id: moi, ...c, donne: true, vu_le: maintenant })),
      { onConflict: 'user_id,id' },
    )
    if (error) throw new Error(`Enregistrement des comptes pub de TikTok : ${error.message}`)
  }
  const { error: e1 } = await admin.from('tiktok_comptes').update({ donne: false }).eq('user_id', moi).lt('vu_le', maintenant)
  if (e1) throw new Error(`Comptes pub de TikTok : ${e1.message}`)
  // Le nom de la connexion : celui du Business Center des comptes, sinon celui du premier compte.
  const nom = comptes.find((c) => c.bc_nom)?.bc_nom ?? comptes[0]?.nom ?? ''
  await admin.from('tiktok_connexions').update({ liste_lue_le: maintenant, ...(nom ? { nom } : {}) }).eq('user_id', moi)
}

export async function jetonTiktok(moi: string): Promise<string | null> {
  const { data, error } = await adminClient().from('tiktok_jetons').select('jeton').eq('user_id', moi).maybeSingle()
  if (error || !data) return null
  return dechiffrerTiktok(String((data as { jeton: string }).jeton))
}

// Ce qui échoue s'écrit dans le journal des lectures : la réponse de TikTok, sans rien qui ressemble à une clé.
// Le journal est un confort : s'il ne s'écrit pas, rien ne s'arrête.
export async function noterTiktok(moi: string, quoi: string, compte: string, debut: string, e: unknown, lignes = 0) {
  const etat = !e ? 'ok' : e instanceof ErreurTiktok && e.genre === 'limite' ? 'limite' : 'erreur'
  const message = !e ? '' : e instanceof ErreurTiktok ? `${e.code} ${e.message}` : e instanceof Error ? e.message : typeof e === 'string' ? e : 'erreur'
  try {
    await adminClient()
      .from('tiktok_lectures')
      .insert({ user_id: moi, quoi, compte_id: compte, debut, fin: new Date().toISOString(), lignes, etat, message: propreTiktok(message) })
  } catch {
    // Rien à faire de plus.
  }
}

// Déconnexion : le jeton et la connexion s'effacent. Les comptes déjà connus restent, avec ce que j'ai coché.
export async function oublierConnexionTiktok(moi: string) {
  const admin = adminClient()
  const { error: e1 } = await admin.from('tiktok_jetons').delete().eq('user_id', moi)
  const { error: e2 } = await admin.from('tiktok_connexions').delete().eq('user_id', moi)
  if (e1 || e2) throw new Error(`Déconnexion de TikTok : ${(e1 ?? e2)?.message}`)
}
