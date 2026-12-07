'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { dossierClient, noterErreurGoogle, relierDossierClient } from '@/lib/donnees-drive'
import { estIdentifiant } from '@/lib/donnees'
import { texte } from '@/lib/format'
import { ErreurGoogle, oublierJeton } from '@/lib/google-api'
import { googlePret } from '@/lib/google-cle'
import { lienDrive } from '@/lib/drive-lien'
import { adminClient, adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'

const PAGE = '/mes-informations/google'

function retour(etat: string, vers = PAGE): never {
  revalidatePath(PAGE)
  revalidatePath('/clients', 'layout')
  redirect(`${vers}${vers.includes('?') ? '&' : '?'}drive=${etat}`)
}

async function moi() {
  const { id } = await utilisateur()
  if (!id) redirect('/connexion')
  return id
}

// « Déconnecter » : Google reprend l'accès, puis Rubis oublie le jeton. Les dossiers restent dans le Drive.
export async function deconnecterGoogle() {
  const proprio = await moi()
  if (!adminPret()) redirect(`${PAGE}?etat=cle`)
  const admin = adminClient()
  await admin.from('google_jetons').delete().eq('user_id', proprio)
  await admin.from('google_connexions').delete().eq('user_id', proprio)
  oublierJeton(proprio)
  revalidatePath(PAGE)
  redirect(`${PAGE}?etat=deconnecte`)
}

// Crée le dossier de chaque client qui n'en a pas encore (les clients des agences, dans le dossier de leur agence).
export async function creerDossiersManquants() {
  const proprio = await moi()
  if (!googlePret() || !adminPret()) redirect(`${PAGE}?etat=cle`)
  const { data } = await adminClient().from('clients').select('id, agence_id').eq('user_id', proprio).is('drive_dossier_id', null)
  const liste = ((data ?? []) as { id: string; agence_id: string | null }[]).sort((a, b) => Number(Boolean(a.agence_id)) - Number(Boolean(b.agence_id)))
  let rates = 0
  for (const c of liste) {
    try {
      await dossierClient(proprio, c.id)
    } catch (e) {
      rates++
      await noterErreurGoogle(proprio, e).catch(() => {})
      if (e instanceof ErreurGoogle && e.genre === 'reconnecter') break
    }
  }
  revalidatePath(PAGE)
  revalidatePath('/clients', 'layout')
  redirect(`${PAGE}?etat=${rates ? 'dossiers_rates' : 'dossiers'}`)
}

// Sur la fiche d'un client : créer son dossier, ou relier un dossier qui existe déjà.
export async function dossierDuClient(formData: FormData) {
  const proprio = await moi()
  const client = String(formData.get('client') ?? '')
  if (!estIdentifiant(client)) redirect('/clients')
  const vers = `/clients/${client}`
  if (!googlePret() || !adminPret()) retour('cle', vers)
  const lien = texte(formData.get('lien'), 500)
  const dossier = lien ? lienDrive(lien)?.dossier : null
  if (lien && !dossier) retour('lien', vers)
  try {
    if (dossier) await relierDossierClient(proprio, client, dossier)
    else await dossierClient(proprio, client)
  } catch (e) {
    await noterErreurGoogle(proprio, e).catch(() => {})
    retour(e instanceof ErreurGoogle && e.genre === 'reconnecter' ? 'reconnecter' : e instanceof ErreurGoogle && (e.genre === 'introuvable' || e.genre === 'refus') ? 'introuvable' : 'erreur', vers)
  }
  retour('ok', vers)
}
