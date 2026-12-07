'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { estIdentifiant } from '@/lib/donnees'
import { etatCompteMeta, jetonMeta, noterEchecMeta, oublierConnexionMeta } from '@/lib/donnees-meta'
import { texte } from '@/lib/format'
import { ErreurMeta, retirerAcces } from '@/lib/meta-api'
import { metaPret } from '@/lib/meta-cle'
import { lireListeMeta, lireToutMeta } from '@/lib/meta-lecture'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'

const PAGE = '/mes-informations/meta'

// Retour sur la page « Meta », avec ce qui vient de se passer.
function retour(etat: string): never {
  revalidatePath(PAGE)
  redirect(`${PAGE}?etat=${etat}`)
}

async function moiOuConnexion() {
  const { supabase, id } = await utilisateur()
  if (!id) redirect('/connexion')
  return { supabase, moi: id }
}

// La lecture des chiffres part après la réponse et continue toute seule, jusqu'à quatre minutes : la page ne l'attend pas.
const lireEnFond = (moi: string) =>
  after(async () => {
    await lireToutMeta(moi, 4 * 60_000).catch(() => null)
  })

// « Lire maintenant » : relit chez Meta la liste des comptes pub et des pages, puis lance la lecture des comptes cochés.
export async function lireMaintenantMeta() {
  const { moi } = await moiOuConnexion()
  if (!metaPret() || !adminPret()) retour('cle')
  const jeton = await jetonMeta(moi)
  if (!jeton) retour('reconnecter')
  let etat = 'lecture'
  try {
    await lireListeMeta(moi, jeton)
  } catch (e) {
    etat = e instanceof ErreurMeta && e.genre === 'jeton' ? 'reconnecter' : e instanceof ErreurMeta && e.genre === 'limite' ? 'attendre' : 'erreur'
    await noterEchecMeta(moi, 'liste', e)
  }
  if (etat === 'lecture') lireEnFond(moi)
  retour(etat)
}

// « Déconnecter » : chez Meta d'abord (l'application perd son accès), puis Rubis oublie le jeton.
// Si Meta ne répond pas, Rubis oublie quand même : plus rien ne se lit.
export async function deconnecterMeta() {
  const { moi } = await moiOuConnexion()
  if (!adminPret()) retour('cle')
  const jeton = metaPret() ? await jetonMeta(moi) : null
  if (jeton) await retirerAcces(jeton).catch(() => null)
  let etat = 'deconnecte'
  try {
    await oublierConnexionMeta(moi)
  } catch {
    etat = 'erreur'
  }
  retour(etat)
}

const identifiantMeta = (v: FormDataEntryValue | null) => {
  const id = texte(v, 32)
  return /^\d{1,32}$/.test(id) ? id : null
}

// Cocher ou décocher un compte pub : Rubis le lit, ou non. Un compte fermé, désactivé ou que Meta ne donne plus ne se coche pas.
export async function basculerCompteMeta(formData: FormData) {
  const { supabase, moi } = await moiOuConnexion()
  const id = identifiantMeta(formData.get('id'))
  if (!id) retour('erreur')
  const lu = formData.get('lu') === '1'
  if (lu) {
    const { data } = await supabase.from('meta_comptes').select('etat,donne').eq('id', id).maybeSingle()
    const compte = data as { etat: number; donne: boolean } | null
    if (!compte || !compte.donne || !etatCompteMeta(compte.etat).lisible) retour('erreur')
  }
  const { error } = await supabase.from('meta_comptes').update({ lu }).eq('id', id)
  if (error) retour('erreur')
  // Un compte qu'on vient de cocher se lit tout de suite, sans attendre la prochaine heure.
  if (lu && metaPret() && adminPret()) lireEnFond(moi)
  revalidatePath(PAGE)
}

// Relier un compte pub de Meta à un de mes comptes pub de Rubis (ou le délier).
export async function relierCompteMeta(formData: FormData) {
  const { supabase } = await moiOuConnexion()
  const id = identifiantMeta(formData.get('id'))
  const choisi = texte(formData.get('compte_pub_id'), 40)
  if (!id || (choisi && !estIdentifiant(choisi))) retour('erreur')
  const { error } = await supabase.from('meta_comptes').update({ compte_pub_id: choisi || null }).eq('id', id)
  // 23505 : ce compte pub de Rubis est déjà relié à un autre compte de Meta.
  if (error) retour(error.code === '23505' ? 'deja' : 'erreur')
  revalidatePath(PAGE)
}

// Ce que vaut une unité de la devise d'un compte de Meta, en dollars, comme je la compte : « 1 roupie = 0,012 $ ».
// Une case vidée efface la valeur : les montants de ce compte restent alors dans sa devise.
export async function reglerValeurMeta(formData: FormData) {
  const { supabase } = await moiOuConnexion()
  const id = identifiantMeta(formData.get('id'))
  if (!id) retour('erreur')
  const saisie = String(formData.get('valeur') ?? '')
    .replace(/[\s\u00a0\u202f$]/g, '')
    .replace(',', '.')
  const valeur = saisie === '' ? null : Number(saisie)
  if (valeur !== null && !(/^\d+(\.\d+)?$/.test(saisie) && valeur > 0 && valeur < 100000)) retour('valeur')
  const { error } = await supabase.from('meta_comptes').update({ valeur_dollar: valeur }).eq('id', id)
  if (error) retour('erreur')
  revalidatePath(PAGE)
  revalidatePath('/campagnes')
}

// Cocher ou décocher une page : Rubis lit le contenu de ses pubs, ou non.
export async function basculerPageMeta(formData: FormData) {
  const { supabase } = await moiOuConnexion()
  const id = identifiantMeta(formData.get('id'))
  if (!id) retour('erreur')
  const { error } = await supabase.from('meta_pages').update({ lue: formData.get('lue') === '1' }).eq('id', id)
  if (error) retour('erreur')
  revalidatePath(PAGE)
}
