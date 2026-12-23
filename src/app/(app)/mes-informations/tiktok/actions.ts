'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { estIdentifiant } from '@/lib/donnees'
import { etatCompteTiktok, jetonTiktok, noterTiktok, oublierConnexionTiktok } from '@/lib/donnees-tiktok'
import { texte } from '@/lib/format'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'
import { ErreurTiktok, retirerAccesTiktok } from '@/lib/tiktok-api'
import { tiktokPret } from '@/lib/tiktok-cle'
import { lireListeTiktok, lireToutTiktok } from '@/lib/tiktok-lecture'

const PAGE = '/mes-informations/tiktok'

// Retour sur la page « TikTok », avec ce qui vient de se passer.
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
    await lireToutTiktok(moi, 4 * 60_000).catch(() => null)
  })

// « Lire maintenant » : relit chez TikTok la liste des comptes pub, puis lance la lecture des comptes cochés.
export async function lireMaintenantTiktok() {
  const { moi } = await moiOuConnexion()
  if (!tiktokPret() || !adminPret()) retour('cle')
  const jeton = await jetonTiktok(moi)
  if (!jeton) retour('reconnecter')
  let etat = 'lecture'
  const debut = new Date().toISOString()
  try {
    await lireListeTiktok(moi, jeton)
  } catch (e) {
    etat = e instanceof ErreurTiktok && e.genre === 'jeton' ? 'reconnecter' : e instanceof ErreurTiktok && e.genre === 'limite' ? 'attendre' : 'erreur'
    await noterTiktok(moi, 'liste', '', debut, e)
  }
  if (etat === 'lecture') lireEnFond(moi)
  retour(etat)
}

// « Déconnecter » : chez TikTok d'abord (l'application perd son accès), puis Rubis oublie le jeton.
// Si TikTok ne répond pas, Rubis oublie quand même : plus rien ne se lit.
export async function deconnecterTiktok() {
  const { moi } = await moiOuConnexion()
  if (!adminPret()) retour('cle')
  const jeton = tiktokPret() ? await jetonTiktok(moi) : null
  if (jeton) await retirerAccesTiktok(jeton).catch(() => null)
  let etat = 'deconnecte'
  try {
    await oublierConnexionTiktok(moi)
  } catch {
    etat = 'erreur'
  }
  retour(etat)
}

const identifiantTiktok = (v: FormDataEntryValue | null) => {
  const id = texte(v, 32)
  return /^\d{1,32}$/.test(id) ? id : null
}
// La devise d'un compte de TikTok, dite comme dans les comptes pub de Rubis.
const deviseRubis = (code: string) => (code === 'USD' || !code ? 'Dollar' : code === 'EUR' ? 'Euro' : code)

// Cocher ou décocher un compte pub : Rubis le lit, ou non. Coché, il se relie tout seul au compte pub de Rubis du même nom,
// et ce compte se crée s'il n'existe pas. Rubis ne demande que si deux comptes de Rubis peuvent correspondre
// (maquette validée le 21/12/2026).
export async function basculerCompteTiktok(formData: FormData) {
  const { supabase, moi } = await moiOuConnexion()
  const id = identifiantTiktok(formData.get('id'))
  if (!id) retour('erreur')
  const lu = formData.get('lu') === '1'
  if (lu) {
    const { data } = await supabase.from('tiktok_comptes').select('nom,devise,etat,donne,compte_pub_id').eq('id', id).maybeSingle()
    const compte = data as { nom: string; devise: string; etat: string; donne: boolean; compte_pub_id: string | null } | null
    if (!compte || !compte.donne || !etatCompteTiktok(compte.etat).lisible) retour('erreur')
    if (!compte.compte_pub_id) {
      const [{ data: rubis }, { data: relies }] = await Promise.all([
        supabase.from('comptes_pub').select('id,nom,plateforme,ferme_le'),
        supabase.from('tiktok_comptes').select('compte_pub_id').not('compte_pub_id', 'is', null),
      ])
      const pris = new Set(((relies ?? []) as { compte_pub_id: string }[]).map((r) => r.compte_pub_id))
      const tous = (rubis ?? []) as { id: string; nom: string; plateforme: string; ferme_le: string | null }[]
      const nom = compte.nom.trim()
      const memes = tous.filter((r) => r.plateforme === 'TikTok' && !r.ferme_le && !pris.has(r.id) && r.nom.trim().toLowerCase() === nom.toLowerCase())
      let relie: string | null = memes.length === 1 ? memes[0].id : null
      if (!memes.length && nom) {
        // Pas de compte de ce nom chez Rubis : il se crée. Un nom déjà pris par un compte d'une autre plateforme reçoit « TikTok ».
        const libre = !tous.some((r) => r.nom.trim().toLowerCase() === nom.toLowerCase())
        const devise = deviseRubis(compte.devise)
        const { data: cree } = await supabase
          .from('comptes_pub')
          .insert({ nom: (libre ? nom : `${nom} TikTok`).slice(0, 60), plateforme: 'TikTok', devise })
          .select('id')
          .maybeSingle()
        relie = (cree as { id: string } | null)?.id ?? null
      }
      const { error } = await supabase.from('tiktok_comptes').update(relie ? { lu, compte_pub_id: relie } : { lu }).eq('id', id)
      if (error) retour('erreur')
      if (tiktokPret() && adminPret()) lireEnFond(moi)
      revalidatePath(PAGE)
      return
    }
  }
  const { error } = await supabase.from('tiktok_comptes').update({ lu }).eq('id', id)
  if (error) retour('erreur')
  // Un compte qu'on vient de cocher se lit tout de suite, sans attendre la prochaine heure.
  if (lu && tiktokPret() && adminPret()) lireEnFond(moi)
  revalidatePath(PAGE)
}

// Relier un compte pub de TikTok à un de mes comptes pub de Rubis, quand deux comptes de Rubis pouvaient correspondre.
export async function relierCompteTiktok(formData: FormData) {
  const { supabase } = await moiOuConnexion()
  const id = identifiantTiktok(formData.get('id'))
  const choisi = texte(formData.get('compte_pub_id'), 40)
  if (!id || (choisi && !estIdentifiant(choisi))) retour('erreur')
  const { error } = await supabase.from('tiktok_comptes').update({ compte_pub_id: choisi || null }).eq('id', id)
  // 23505 : ce compte pub de Rubis est déjà relié à un autre compte de TikTok.
  if (error) retour(error.code === '23505' ? 'deja' : 'erreur')
  revalidatePath(PAGE)
}
