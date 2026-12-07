import { headers } from 'next/headers'
import { ErreurMeta, type CompteLu, type PageLue } from './meta-api'
import { chiffrer, dechiffrer } from './meta-cle'
import { adminClient } from './supabase/admin'
import { createClient } from './supabase/server'

// La connexion de Rubis à Meta, côté base. Les lectures de la page passent par le compte connecté (la base ne rend que mes lignes).
// Les écritures passent par la clé secrète du serveur, toujours pour la personne dont la session vient d'être vérifiée.

export type ConnexionMeta = {
  meta_id: string
  nom: string
  accordees: string[]
  refusees: string[]
  connecte_le: string
  expire_le: string | null
  liste_lue_le: string | null
}
export type CompteMeta = {
  id: string
  nom: string
  devise: string
  fuseau: string
  etat: number
  bm_id: string
  bm_nom: string
  lu: boolean
  compte_pub_id: string | null
  donne: boolean
  lu_le: string | null
  historique_jusqua: string | null
  historique_fini: boolean
}
export type PageMeta = { id: string; nom: string; categorie: string; lue: boolean; donnee: boolean; client_id: string | null; photo: string; instagram: string }

// L'état d'un compte pub chez Meta, dit simplement. « lisible » : Rubis peut le lire (un compte fermé ou désactivé ne se coche pas).
type Ton = 'ok' | 'attention' | 'alerte' | 'discret'
const ETATS: Record<number, { label: string; ton: Ton; lisible: boolean }> = {
  1: { label: 'Actif', ton: 'ok', lisible: true },
  2: { label: 'Désactivé', ton: 'alerte', lisible: false },
  3: { label: 'Non réglé', ton: 'alerte', lisible: true },
  7: { label: 'En examen chez Meta', ton: 'attention', lisible: true },
  8: { label: 'Paiement en attente', ton: 'attention', lisible: true },
  9: { label: 'Délai de grâce', ton: 'attention', lisible: true },
  100: { label: 'Fermeture en cours', ton: 'discret', lisible: false },
  101: { label: 'Fermé', ton: 'discret', lisible: false },
}
export const etatCompteMeta = (etat: number) => ETATS[etat] ?? { label: 'État inconnu', ton: 'discret' as Ton, lisible: true }

export async function lireConnexionMeta(): Promise<ConnexionMeta | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('meta_connexions').select('meta_id,nom,accordees,refusees,connecte_le,expire_le,liste_lue_le').maybeSingle()
  if (error) throw new Error(`Lecture de la connexion Meta : ${error.message}`)
  return (data as ConnexionMeta | null) ?? null
}

export async function listerComptesMeta(): Promise<CompteMeta[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('meta_comptes').select('id,nom,devise,fuseau,etat,bm_id,bm_nom,lu,compte_pub_id,donne,lu_le,historique_jusqua,historique_fini').order('nom')
  if (error) throw new Error(`Lecture des comptes pub de Meta : ${error.message}`)
  return data as CompteMeta[]
}

export async function listerPagesMeta(): Promise<PageMeta[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('meta_pages').select('id,nom,categorie,lue,donnee,client_id,photo,instagram').order('nom')
  if (error) throw new Error(`Lecture des pages de Meta : ${error.message}`)
  return data as PageMeta[]
}

export type LectureMeta = { id: number; compte_id: string; quoi: string; debut: string; lignes: number; etat: 'ok' | 'erreur' | 'limite'; message: string }
export type EtatLecture = { campagnes: number; adsets: number; ads: number; jours: number; derniere: LectureMeta | null; echecs: LectureMeta[] }

// Où en est la lecture : ce qui est déjà rangé dans Rubis, la dernière étape faite, et ce qui a échoué depuis deux jours.
export async function lireEtatLecture(): Promise<EtatLecture> {
  const supabase = await createClient()
  const compter = async (table: string) => {
    const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true })
    if (error) throw new Error(`Lecture de ${table} : ${error.message}`)
    return count ?? 0
  }
  const champs = 'id,compte_id,quoi,debut,lignes,etat,message'
  const depuis = new Date(Date.now() - 48 * 3600_000).toISOString()
  const [campagnes, adsets, ads, jours, derniere, echecs] = await Promise.all([
    compter('meta_campagnes'),
    compter('meta_adsets'),
    compter('meta_ads'),
    compter('meta_jours'),
    supabase.from('meta_lectures').select(champs).order('debut', { ascending: false }).limit(1),
    supabase.from('meta_lectures').select(champs).neq('etat', 'ok').gte('debut', depuis).order('debut', { ascending: false }).limit(12),
  ])
  if (derniere.error) throw new Error(`Lecture du journal Meta : ${derniere.error.message}`)
  if (echecs.error) throw new Error(`Lecture du journal Meta : ${echecs.error.message}`)
  return { campagnes, adsets, ads, jours, derniere: ((derniere.data as LectureMeta[])[0] ?? null), echecs: echecs.data as LectureMeta[] }
}

// L'adresse où Meta renvoie après sa fenêtre. Elle doit être écrite à l'identique dans l'application, chez Meta.
// L'hôte vient du navigateur : derrière l'hébergeur, l'adresse que voit le serveur n'est pas celle du site.
export async function adresseRetourMeta() {
  const entetes = await headers()
  const hote = entetes.get('x-forwarded-host') ?? entetes.get('host') ?? ''
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(hote)
  return `${local ? 'http' : 'https'}://${hote}/api/meta/retour`
}

// ---------- Écritures du serveur ----------

export async function enregistrerConnexionMeta(
  moi: string,
  c: { meta_id: string; nom: string; accordees: string[]; refusees: string[]; expire_le: string | null },
  jeton: string,
) {
  const admin = adminClient()
  const maintenant = new Date().toISOString()
  const { error: e1 } = await admin.from('meta_jetons').upsert({ user_id: moi, jeton: chiffrer(jeton), cree_le: maintenant }, { onConflict: 'user_id' })
  if (e1) throw new Error(`Enregistrement du jeton Meta : ${e1.message}`)
  const { error: e2 } = await admin.from('meta_connexions').upsert({ user_id: moi, ...c, connecte_le: maintenant }, { onConflict: 'user_id' })
  if (e2) throw new Error(`Enregistrement de la connexion Meta : ${e2.message}`)
}

// Range la liste rendue par Meta. Ce que j'ai coché ou relié reste en place ; ce que Meta ne donne plus est marqué.
// « pages » vide (null) : la liste des pages n'a pas pu être lue, on ne touche pas à celles déjà connues.
export async function rangerListeMeta(moi: string, comptes: CompteLu[], pages: PageLue[] | null) {
  const admin = adminClient()
  const maintenant = new Date().toISOString()
  if (comptes.length) {
    const { error } = await admin.from('meta_comptes').upsert(comptes.map((c) => ({ user_id: moi, ...c, donne: true, vu_le: maintenant })), { onConflict: 'user_id,id' })
    if (error) throw new Error(`Enregistrement des comptes pub de Meta : ${error.message}`)
  }
  const { error: e1 } = await admin.from('meta_comptes').update({ donne: false }).eq('user_id', moi).lt('vu_le', maintenant)
  if (e1) throw new Error(`Comptes pub de Meta : ${e1.message}`)
  if (pages) {
    if (pages.length) {
      const { error } = await admin.from('meta_pages').upsert(pages.map((p) => ({ user_id: moi, ...p, donnee: true, vue_le: maintenant })), { onConflict: 'user_id,id' })
      if (error) throw new Error(`Enregistrement des pages de Meta : ${error.message}`)
    }
    const { error: e2 } = await admin.from('meta_pages').update({ donnee: false }).eq('user_id', moi).lt('vue_le', maintenant)
    if (e2) throw new Error(`Pages de Meta : ${e2.message}`)
  }
  const { error: e3 } = await admin.from('meta_connexions').update({ liste_lue_le: maintenant }).eq('user_id', moi)
  if (e3) throw new Error(`Connexion Meta : ${e3.message}`)
}

// Le jeton de Meta d'une personne, en clair, pour un appel à Meta. Ne sort jamais du serveur.
export async function jetonMeta(moi: string): Promise<string | null> {
  const { data, error } = await adminClient().from('meta_jetons').select('jeton').eq('user_id', moi).maybeSingle()
  if (error || !data) return null
  return dechiffrer(String((data as { jeton: string }).jeton))
}

// Ce qui échoue hors d'une lecture (la connexion, la liste des comptes) s'écrit aussi dans le journal des lectures :
// le message de Meta, sans rien qui ressemble à une clé. Le journal est un confort : s'il ne s'écrit pas, rien ne s'arrête.
export async function noterEchecMeta(moi: string, quoi: string, e: unknown) {
  const message = e instanceof ErreurMeta ? `${e.code}${e.sous ? `/${e.sous}` : ''} ${e.message}` : e instanceof Error ? e.message : typeof e === 'string' ? e : 'erreur'
  const etat = e instanceof ErreurMeta && e.genre === 'limite' ? 'limite' : 'erreur'
  try {
    await adminClient()
      .from('meta_lectures')
      .insert({ user_id: moi, quoi, etat, message: message.replace(/[A-Za-z0-9_|-]{24,}/g, '…').slice(0, 400) })
  } catch {
    // Rien à faire de plus.
  }
}

// Déconnexion : le jeton et la connexion s'effacent. Les comptes et les pages déjà connus restent, avec ce que j'ai coché.
export async function oublierConnexionMeta(moi: string) {
  const admin = adminClient()
  const { error: e1 } = await admin.from('meta_jetons').delete().eq('user_id', moi)
  const { error: e2 } = await admin.from('meta_connexions').delete().eq('user_id', moi)
  if (e1 || e2) throw new Error(`Déconnexion de Meta : ${(e1 ?? e2)?.message}`)
}

// Les comptes Meta lus par Rubis, avec le compte pub de Rubis auquel chacun est relié.
export async function listerComptesMetaRelies(): Promise<{ id: string; nom: string; devise: string; compte_pub_id: string }[]> {
  const supabase = await createClient()
  const { data } = await supabase.from('meta_comptes').select('id,nom,devise,compte_pub_id').eq('lu', true).not('compte_pub_id', 'is', null)
  return (data ?? []) as { id: string; nom: string; devise: string; compte_pub_id: string }[]
}
