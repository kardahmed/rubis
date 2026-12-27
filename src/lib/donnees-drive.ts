import { headers } from 'next/headers'
import { ErreurGoogle, creerDossierDrive, infosDrive, partagerDrive, DOSSIER } from './google-api'
import { googlePret } from './google-cle'
import { adminClient, adminPret } from './supabase/admin'
import { utilisateur } from './supabase/server'

// Le Drive de Rubis : la connexion, le dossier « Clients Rubis », le dossier de chaque client, et qui peut lire quoi.
// Tout se fait avec la clé secrète du serveur, après avoir vérifié qui demande.

export type ConnexionGoogle = { email: string; nom: string; connecte_le: string; dossier_parent_id: string | null; erreur: string; erreur_le: string | null }

export const NOM_PARENT = 'Clients Rubis'

export async function adresseRetourGoogle() {
  const entetes = await headers()
  const hote = entetes.get('x-forwarded-host') ?? entetes.get('host') ?? ''
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(hote)
  return `${local ? 'http' : 'https'}://${hote}/api/google/retour`
}

export async function origineSite() {
  const entetes = await headers()
  const hote = entetes.get('x-forwarded-host') ?? entetes.get('host') ?? ''
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(hote)
  return `${local ? 'http' : 'https'}://${hote}`
}

export async function lireConnexionGoogle(proprio: string): Promise<ConnexionGoogle | null> {
  if (!adminPret()) return null
  const { data } = await adminClient().from('google_connexions').select('email, nom, connecte_le, dossier_parent_id, erreur, erreur_le').eq('user_id', proprio).maybeSingle()
  return (data as ConnexionGoogle | null) ?? null
}

export const driveDisponible = async (proprio: string) => googlePret() && adminPret() && Boolean(await lireConnexionGoogle(proprio))

export async function noterErreurGoogle(proprio: string, e: unknown) {
  const message = (e instanceof Error ? e.message : String(e)).replace(/[A-Za-z0-9_.-]{40,}/g, '…').slice(0, 300)
  await adminClient().from('google_connexions').update({ erreur: message, erreur_le: new Date().toISOString() }).eq('user_id', proprio)
}

// Le dossier « Clients Rubis » à la racine de mon Drive : créé la première fois, retrouvé ensuite.
export async function dossierParent(proprio: string): Promise<string> {
  const c = await lireConnexionGoogle(proprio)
  if (!c) throw new ErreurGoogle('Google Drive n’est pas connecté.', 0, 'reconnecter')
  if (c.dossier_parent_id) {
    try {
      const f = await infosDrive(proprio, c.dossier_parent_id)
      if (!f.trashed && f.mimeType === DOSSIER) return f.id
    } catch (e) {
      if (!(e instanceof ErreurGoogle && e.genre === 'introuvable')) throw e
    }
  }
  const nouveau = await creerDossierDrive(proprio, NOM_PARENT, null)
  await adminClient().from('google_connexions').update({ dossier_parent_id: nouveau.id }).eq('user_id', proprio)
  return nouveau.id
}

type FicheDrive = { id: string; user_id: string; nom: string; email: string; agence_id: string | null; drive_dossier_id: string | null; drive_partage: string }

async function ficheClient(proprio: string, clientId: string): Promise<FicheDrive | null> {
  const { data } = await adminClient().from('clients').select('id, user_id, nom, email, agence_id, drive_dossier_id, drive_partage').eq('id', clientId).eq('user_id', proprio).maybeSingle()
  return (data as FicheDrive | null) ?? null
}

// L'email avec lequel partager le dossier d'un client : celui de son espace s'il en a un, sinon celui de sa fiche.
async function emailDePartage(f: FicheDrive) {
  const { data } = await adminClient().from('espaces').select('email').eq('client_id', f.id).maybeSingle()
  const email = String((data as { email?: string } | null)?.email || f.email || '').trim().toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : ''
}

// Partage le dossier d'un client avec son email, si ce n'est pas déjà fait. Un échec se note sur la fiche, sans rien bloquer.
export async function partagerDossierClient(proprio: string, clientId: string) {
  const f = await ficheClient(proprio, clientId)
  if (!f?.drive_dossier_id || f.agence_id) return
  const email = await emailDePartage(f)
  if (!email || email === f.drive_partage) return
  try {
    await partagerDrive(proprio, f.drive_dossier_id, email, 'Votre dossier pour vos visuels publicitaires. Vous pouvez aussi les déposer directement depuis votre espace Rubis.')
    await adminClient().from('clients').update({ drive_partage: email, drive_erreur: '' }).eq('id', f.id)
  } catch (e) {
    // La raison de Google reste notée (27/12/2026) : sans elle, on ne savait pas pourquoi un partage n'avait pas abouti.
    const raison = e instanceof ErreurGoogle ? e.raison || e.message : e instanceof Error ? e.message : ''
    const pasGoogle = e instanceof ErreurGoogle && (e.raison === 'invalidSharingRequest' || /not.*google account|invalidSharingRequest/i.test(e.message))
    const message = pasGoogle
      ? `${email} n’est pas un compte Google : le client téléverse depuis Rubis, mais n’ouvre pas le dossier dans Drive.`
      : `Le partage avec ${email} n’a pas abouti${raison ? ` (Google : ${raison.slice(0, 120)})` : ''}.`
    await adminClient().from('clients').update({ drive_erreur: message }).eq('id', f.id)
  }
}

// Le dossier Drive d'un client. Absent ou supprimé : il est créé (dans celui de son agence pour le client d'une agence,
// sinon dans « Clients Rubis »), puis partagé avec le client.
export async function dossierClient(proprio: string, clientId: string): Promise<string> {
  const f = await ficheClient(proprio, clientId)
  if (!f) throw new ErreurGoogle('Ce client est introuvable.', 0, 'introuvable')
  if (f.drive_dossier_id) {
    try {
      const d = await infosDrive(proprio, f.drive_dossier_id)
      if (!d.trashed && d.mimeType === DOSSIER) return d.id
    } catch (e) {
      if (!(e instanceof ErreurGoogle && (e.genre === 'introuvable' || e.genre === 'refus'))) throw e
    }
  }
  const parent = f.agence_id ? await dossierClient(proprio, f.agence_id) : await dossierParent(proprio)
  const d = await creerDossierDrive(proprio, f.nom, parent)
  await adminClient().from('clients').update({ drive_dossier_id: d.id, drive_partage: '', drive_erreur: '' }).eq('id', f.id)
  if (!f.agence_id) await partagerDossierClient(proprio, f.id)
  return d.id
}

// Relie un dossier qui existe déjà à un client (le lien d'un dossier de mon Drive).
export async function relierDossierClient(proprio: string, clientId: string, dossier: string) {
  const f = await ficheClient(proprio, clientId)
  if (!f) throw new ErreurGoogle('Ce client est introuvable.', 0, 'introuvable')
  const d = await infosDrive(proprio, dossier)
  if (d.trashed || d.mimeType !== DOSSIER) throw new ErreurGoogle('Ce lien n’est pas un dossier de Drive.', 0, 'introuvable')
  await adminClient().from('clients').update({ drive_dossier_id: d.id, drive_partage: '', drive_erreur: '' }).eq('id', f.id)
  if (!f.agence_id) await partagerDossierClient(proprio, f.id)
}

// Crée le dossier d'un client tout de suite après sa création, si Drive est connecté. Un échec ne bloque pas :
// le dossier se crée de toute façon au premier fichier téléversé.
export async function dossierAuDepart(proprio: string, clientId: string) {
  if (!(await driveDisponible(proprio))) return
  try {
    await dossierClient(proprio, clientId)
    await partagerDossierClient(proprio, clientId)
  } catch (e) {
    await noterErreurGoogle(proprio, e).catch(() => {})
  }
}

// ---------- Qui lit quoi ----------

// La personne connectée : moi (tout mon Drive), ou un client (seulement ce qui est sous son dossier).
export type AccesDrive = { proprio: string; client: string | null; racine: string | null }

export async function accesDrive(): Promise<AccesDrive | null> {
  const { supabase, id } = await utilisateur()
  if (!id) return null
  const { data } = await supabase.auth.getClaims()
  const estClient = (data?.claims?.app_metadata as { rubis?: string } | undefined)?.rubis === 'client'
  if (!estClient) return { proprio: id, client: null, racine: null }
  const { data: e } = await adminClient().from('espaces').select('client_id, gerant').eq('user_id', id).maybeSingle()
  if (!e) return null
  const espace = e as { client_id: string; gerant: string }
  // Drive pas connecté : pas de racine, le client ne lit que des liens publics.
  if (!(await driveDisponible(espace.gerant))) return { proprio: espace.gerant, client: espace.client_id, racine: null }
  const racine = await dossierClient(espace.gerant, espace.client_id)
  return { proprio: espace.gerant, client: espace.client_id, racine }
}

// Vrai si le fichier (ou dossier) est dans la racine permise, à 4 niveaux au plus. Les réponses se gardent 10 minutes.
const permis = new Map<string, number>()
export async function dansLaRacine(a: AccesDrive, id: string): Promise<boolean> {
  if (!a.client) return true
  if (!a.racine) return false
  if (id === a.racine) return true
  const cle = `${a.racine}:${id}`
  if ((permis.get(cle) ?? 0) > Date.now()) return true
  let courant = id
  for (let i = 0; i < 4; i++) {
    const f = await infosDrive(a.proprio, courant).catch(() => null)
    const parent = f?.parents?.[0]
    if (!parent) return false
    if (parent === a.racine) {
      permis.set(cle, Date.now() + 600000)
      return true
    }
    courant = parent
  }
  return false
}

// Le dossier d'un client de l'agence connectée (ou le sien) : un client ne peut demander que lui-même ou ses propres clients.
export async function dossierPourClient(a: AccesDrive, clientId: string | null): Promise<string> {
  if (!a.client) {
    if (!clientId) return dossierParent(a.proprio)
    return dossierClient(a.proprio, clientId)
  }
  if (!a.racine) throw new ErreurGoogle('Le Drive n’est pas encore prêt.', 0, 'reconnecter')
  if (!clientId || clientId === a.client) return a.racine
  const { data } = await adminClient().from('clients').select('agence_id').eq('id', clientId).eq('user_id', a.proprio).maybeSingle()
  if ((data as { agence_id?: string } | null)?.agence_id !== a.client) throw new ErreurGoogle('Ce client est introuvable.', 0, 'introuvable')
  return dossierClient(a.proprio, clientId)
}
