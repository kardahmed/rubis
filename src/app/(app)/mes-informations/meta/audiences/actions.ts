'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { jetonMeta, noterEchecMeta } from '@/lib/donnees-meta'
import { lireAudience, type AudienceMeta } from '@/lib/meta'
import { EVENEMENTS_VIDEO, ciblageDepuisMeta, creerAudienceMeta, lireAudiencesMeta, lireEnregistreesMeta, type Creation } from '@/lib/meta-audiences'
import { texte } from '@/lib/format'
import { adminClient } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const PAGE = '/mes-informations/meta/audiences'
function retour(etat: string, message = ''): never {
  revalidatePath(PAGE)
  redirect(`${PAGE}?etat=${etat}${message ? `&message=${encodeURIComponent(message.slice(0, 300))}` : ''}`)
}
const ID_META = /^\d{1,32}$/

// Relit tout de suite les audiences des comptes cochés (la lecture de l'heure le fait aussi, toutes les cinq heures).
async function relireAudiences(moi: string, jeton: string, comptes: string[]) {
  const admin = adminClient()
  for (const compte of comptes) {
    const vu_le = new Date().toISOString()
    const audiences = await lireAudiencesMeta(jeton, compte)
    if (audiences.length) await admin.from('meta_audiences').upsert(audiences.map((a) => ({ user_id: moi, ...a, vu_le })), { onConflict: 'user_id,id' })
    const enregistrees = await lireEnregistreesMeta(jeton, compte)
    if (enregistrees.length) await admin.from('meta_audiences_enregistrees').upsert(enregistrees.map((a) => ({ user_id: moi, ...a, vu_le })), { onConflict: 'user_id,id' })
    await admin.from('meta_audiences').delete().eq('user_id', moi).eq('compte_id', compte).lt('vu_le', vu_le)
    await admin.from('meta_audiences_enregistrees').delete().eq('user_id', moi).eq('compte_id', compte).lt('vu_le', vu_le)
    await admin.from('meta_comptes').update({ audiences_lues_le: vu_le }).eq('user_id', moi).eq('id', compte)
  }
}

export async function lireAudiencesMaintenant() {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const jeton = await jetonMeta(moi)
  if (!jeton) retour('reconnecter')
  const { data } = await supabase.from('meta_comptes').select('id').eq('lu', true)
  try {
    await relireAudiences(moi, jeton, ((data ?? []) as { id: string }[]).map((c) => c.id))
  } catch (e) {
    await noterEchecMeta(moi, 'audiences', e)
    retour('erreur', e instanceof Error ? e.message : '')
  }
  retour('lues')
}

// Je rattache une audience à un de mes clients (ou je la détache) : c'est ce qui la montre dans ses plans et à son agence.
export async function rattacherAudience(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = String(formData.get('id') ?? '')
  const client = String(formData.get('client') ?? '')
  if (!ID_META.test(id) || (client && !estIdentifiant(client))) retour('erreur')
  const { error } = await supabase.from('meta_audiences').update({ client_id: client || null }).eq('id', id)
  if (error) retour('erreur')
  retour('rattachee')
}

// Je crée une audience chez Meta, sur un compte que Rubis lit, et je la rattache à un client.
export async function creerAudience(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 500)]))
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Reconnecte-toi.', valeurs }
  const compte = String(formData.get('compte') ?? '')
  const { data: c } = await supabase.from('meta_comptes').select('id').eq('id', compte).eq('lu', true).maybeSingle()
  if (!c) return { erreur: 'Choisis un compte pub lu par Rubis.', valeurs }
  const client = String(formData.get('client') ?? '')
  if (client && !estIdentifiant(client)) return { erreur: 'Ce client est introuvable.', valeurs }
  const nom = texte(formData.get('nom'), 120)
  if (!nom) return { erreur: 'Donne un nom à l’audience.', valeurs }
  const jours = Math.round(Number(formData.get('jours')))
  const type = String(formData.get('type') ?? '')
  let creation: Creation
  if (type === 'site') {
    const pixel = String(formData.get('pixel') ?? '')
    const qui = (['tout', 'page', 'evenement'] as const).find((q) => q === formData.get('qui')) ?? 'tout'
    const valeur = texte(formData.get(qui === 'page' ? 'page_url' : 'evenement'), 200)
    if (!ID_META.test(pixel)) return { erreur: 'Choisis le pixel.', valeurs }
    if (qui !== 'tout' && !valeur) return { erreur: qui === 'page' ? 'Écris une partie de l’adresse de la page.' : 'Choisis l’événement.', valeurs }
    if (!(jours >= 1 && jours <= 180)) return { erreur: 'Une audience de visiteurs se garde de 1 à 180 jours.', valeurs }
    creation = { type, nom, pixel, qui, valeur, jours }
  } else if (type === 'interactions') {
    const page = String(formData.get('page') ?? '')
    const source = formData.get('source') === 'instagram' ? 'instagram' : 'page'
    const { data: p } = await supabase.from('meta_pages').select('id').eq('id', page).eq('donnee', true).maybeSingle()
    if (!p) return { erreur: 'Choisis la page Facebook.', valeurs }
    if (!(jours >= 1 && jours <= 365)) return { erreur: 'Une audience d’interactions se garde de 1 à 365 jours.', valeurs }
    creation = { type, nom, source, page, jours }
  } else if (type === 'similaire') {
    const origine = String(formData.get('origine') ?? '')
    const { data: o } = await supabase.from('meta_audiences').select('id').eq('id', origine).eq('compte_id', compte).maybeSingle()
    if (!o) return { erreur: 'Choisis l’audience de départ, sur ce compte.', valeurs }
    const pourcent = Math.round(Number(formData.get('pourcent')))
    if (!(pourcent >= 1 && pourcent <= 10)) return { erreur: 'Une audience similaire va de 1 à 10 % du pays.', valeurs }
    const pays = String(formData.get('pays') ?? 'DZ')
    if (!/^[A-Z]{2}$/.test(pays)) return { erreur: 'Choisis le pays.', valeurs }
    creation = { type, nom, origine, pourcent, pays }
  } else if (type === 'video') {
    const videos = formData.getAll('videos').map(String).filter((x) => ID_META.test(x)).slice(0, 50)
    if (videos.length === 0) return { erreur: 'Choisis au moins une vidéo.', valeurs }
    const evenement = String(formData.get('evenement_video') ?? '')
    if (!EVENEMENTS_VIDEO.some(([k]) => k === evenement)) return { erreur: 'Choisis ce que la personne a regardé.', valeurs }
    if (!(jours >= 1 && jours <= 365)) return { erreur: 'Une audience de vidéo se garde de 1 à 365 jours.', valeurs }
    creation = { type, nom, videos, evenement, jours }
  } else if (type === 'liste') {
    const fichier = formData.get('fichier')
    if (!(fichier instanceof File) || fichier.size === 0) return { erreur: 'Choisis le fichier de la liste.', valeurs }
    if (fichier.size > 5 * 1024 * 1024) return { erreur: 'Le fichier dépasse 5 Mo.', valeurs }
    // Une valeur par cellule : numéros et e-mails, le reste est ignoré. Le fichier n'est gardé nulle part.
    const lignes = (await fichier.text()).split(/[\r\n,;\t]+/).map((x) => x.trim().replace(/^"|"$/g, '')).filter(Boolean).slice(0, 200000)
    creation = { type, nom, lignes }
  } else return { erreur: 'Choisis le type d’audience.', valeurs }

  const jeton = await jetonMeta(moi)
  if (!jeton) return { erreur: 'Meta a fermé la connexion. Reconnecte Meta, puis recommence.', valeurs }
  let id: string
  try {
    id = await creerAudienceMeta(jeton, compte, creation)
  } catch (e) {
    await noterEchecMeta(moi, 'audience', e)
    const m = e instanceof Error ? e.message : ''
    return { erreur: /terms|conditions|tos/i.test(m) ? `Meta demande d’abord d’accepter ses conditions des audiences personnalisées dans le gestionnaire de publicités, pour ce compte. Réponse de Meta : ${m}` : `Meta a refusé la création. ${m}`, valeurs }
  }
  try {
    await relireAudiences(moi, jeton, [compte])
  } catch {
    // L'audience est créée : la lecture suivante la ramènera.
  }
  if (client) await supabase.from('meta_audiences').update({ client_id: client }).eq('id', id)
  retour('creee')
}

// Une audience enregistrée de Meta, reprise comme ciblage de Rubis pour un client.
export async function reprendreEnregistree(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = String(formData.get('id') ?? '')
  const client = String(formData.get('client') ?? '')
  if (!ID_META.test(id) || (client && !estIdentifiant(client))) retour('erreur')
  const { data } = await supabase.from('meta_audiences_enregistrees').select('nom,ciblage').eq('id', id).maybeSingle()
  if (!data) retour('erreur')
  const e = data as { nom: string; ciblage: Record<string, unknown> }
  const { error } = await supabase.from('ciblages').insert({ nom: e.nom.slice(0, 120) || 'Audience enregistrée', client_id: client || null, audience: ciblageDepuisMeta(e.ciblage) })
  if (error) retour('erreur')
  retour('reprise')
}

export async function supprimerCiblage(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) retour('erreur')
  await supabase.from('ciblages').delete().eq('id', id)
  retour('ciblage_retire')
}

// « Enregistrer ce ciblage », depuis un ad set : les réglages de son audience, sous un nom, pour un client.
export async function enregistrerCiblage(client: string, nom: string, audience: AudienceMeta): Promise<{ ok?: string; erreur?: string }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Reconnecte-toi.' }
  const n = texte(nom, 120)
  if (!n) return { erreur: 'Donne un nom au ciblage.' }
  if (client && !estIdentifiant(client)) return { erreur: 'Ce client est introuvable.' }
  const a = lireAudience(audience)
  const { error } = await supabase.from('ciblages').insert({ nom: n, client_id: client || null, audience: a })
  if (error) return { erreur: 'Le ciblage n’a pas pu être enregistré.' }
  revalidatePath(PAGE)
  return { ok: `Ciblage « ${n} » enregistré.` }
}
