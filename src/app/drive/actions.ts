'use server'

import { accesDrive, dansLaRacine, dossierParent, dossierPourClient, driveDisponible, noterErreurGoogle, origineSite } from '@/lib/donnees-drive'
import { DOSSIER, ErreurGoogle, corbeilleDrive, creerDossierDrive, infosDrive, lienDossierDrive, sessionEnvoiDrive } from '@/lib/google-api'
import { lireDrive, visuelDe, type FichierDrive } from '@/lib/drive'
import { lienDrive } from '@/lib/drive-lien'

export type Apercu = { fichiers: FichierDrive[]; probleme: string | null }

// L'aperçu du créatif d'un ad : ce que Rubis trouve dans le lien Drive.
// Drive connecté : lu avec mon accès. Un client ne voit que ce qui est sous son propre dossier.
export async function apercuDrive(url: string): Promise<Apercu> {
  if (typeof url !== 'string' || !url) return { fichiers: [], probleme: null }
  const a = await accesDrive().catch(() => null)
  if (!a) return { fichiers: [], probleme: 'Reconnectez-vous pour voir le créatif.' }
  const lien = lienDrive(url.slice(0, 500))
  const prive = await driveDisponible(a.proprio)
  if (prive && lien && a.client && !(await dansLaRacine(a, (lien.dossier ?? lien.fichier) as string))) {
    // Un lien hors de son dossier : un client le lit seulement s'il est public, comme avant.
    const lu = await lireDrive(url.slice(0, 500))
    return finir(lu)
  }
  return finir(await lireDrive(url.slice(0, 500), prive ? a.proprio : null))
}

function finir(lu: Apercu): Apercu {
  if (lu.probleme) return lu
  const choix = visuelDe(lu.fichiers)
  // L'identifiant d'un fichier privé reste : la vignette passe par Rubis, qui vérifie l'accès à chaque fois.
  return { fichiers: lu.fichiers.slice(0, 12), probleme: typeof choix === 'string' ? choix : null }
}

// ---------- Téléverser ----------

const IMAGE_MAX = 30 * 1024 * 1024
const VIDEO_MAX = 4 * 1024 * 1024 * 1024

export type Ouverture = { session: string; dossier: string } | { erreur: string }

// Le Drive est-il prêt pour téléverser ? (Connecté chez moi, et pour un client : son dossier existe ou se crée.)
export async function televersementPret(): Promise<boolean> {
  const a = await accesDrive().catch(() => null)
  if (!a) return false
  if (!(await driveDisponible(a.proprio))) return false
  return !a.client || Boolean(a.racine)
}

// Prépare l'envoi d'un fichier : le dossier du créatif (créé dans celui du client s'il n'existe pas), puis une adresse
// d'envoi chez Google. Le navigateur envoie ensuite le fichier directement à Google, sans passer par Rubis.
// Une pub prend une image, ou une vidéo avec au plus une image d'aperçu : le dossier ne reçoit rien de plus.
// « libre » : un dossier de visuels (une demande de campagne), sans la règle d'une pub.
export async function ouvrirEnvoi(d: { dossier: string; client: string | null; libelle: string; nom: string; type: string; taille: number; libre?: boolean }): Promise<Ouverture> {
  const a = await accesDrive().catch(() => null)
  if (!a) return { erreur: 'Reconnectez-vous, puis réessayez.' }
  if (!(await driveDisponible(a.proprio))) return { erreur: 'Le téléversement n’est pas encore ouvert. Collez un lien Drive à la place.' }
  const type = String(d.type ?? '')
  const taille = Number(d.taille)
  const genre = type.startsWith('video/') ? 'video' : type.startsWith('image/') ? 'image' : null
  if (!genre) return { erreur: 'Choisissez une vidéo ou une image.' }
  if (!Number.isFinite(taille) || taille <= 0) return { erreur: 'Ce fichier est vide.' }
  if (genre === 'image' && taille > IMAGE_MAX) return { erreur: 'L’image dépasse 30 Mo : Meta la refuse.' }
  if (genre === 'video' && taille > VIDEO_MAX) return { erreur: 'La vidéo dépasse 4 Go : Meta la refuse.' }
  const client = typeof d.client === 'string' && /^[0-9a-f-]{36}$/i.test(d.client) ? d.client : null
  try {
    // Le dossier déjà choisi pour ce créatif, s'il est bien sous le dossier permis ; sinon un nouveau.
    // Moi : un dossier repris seulement s'il est sous « Clients Rubis » (sinon un lien collé d'ailleurs se remplace).
    let dossier: string | null = null
    const lien = lienDrive(String(d.dossier ?? '').slice(0, 500))
    const borne = a.client ? a : { ...a, client: 'moi', racine: await dossierParent(a.proprio) }
    if (lien?.dossier && (await dansLaRacine(borne, lien.dossier))) {
      const f = await infosDrive(a.proprio, lien.dossier).catch(() => null)
      if (f && !f.trashed && f.mimeType === DOSSIER) dossier = f.id
    }
    if (dossier && !d.libre) {
      const deja = (await lireDrive(lienDossierDrive(dossier), a.proprio)).fichiers
      const videos = deja.filter((f) => f.genre === 'video').length
      const images = deja.filter((f) => f.genre === 'image').length
      if (genre === 'video' && videos) return { erreur: 'Ce créatif a déjà une vidéo : retirez-la d’abord.' }
      if (genre === 'image' && images) return { erreur: 'Ce créatif a déjà une image : retirez-la d’abord.' }
    } else {
      const parent = await dossierPourClient(a, client)
      dossier = (await creerDossierDrive(a.proprio, String(d.libelle ?? '').replace(/\s+/g, ' ').trim().slice(0, 150) || 'Créatif', parent)).id
    }
    const session = await sessionEnvoiDrive(a.proprio, { nom: String(d.nom ?? '').slice(0, 200) || (genre === 'video' ? 'video' : 'image'), type, taille, dossier }, await origineSite())
    return { session, dossier: lienDossierDrive(dossier) }
  } catch (e) {
    await noterErreurGoogle(a.proprio, e).catch(() => {})
    if (e instanceof ErreurGoogle && e.genre === 'reconnecter') return { erreur: 'Le Drive de votre agence est déconnecté pour l’instant. Réessayez plus tard.' }
    return { erreur: 'Le téléversement n’a pas pu commencer. Réessayez.' }
  }
}

// Retire un fichier d'un créatif : il part dans la corbeille de Drive (récupérable 30 jours). Seulement sous le dossier permis.
export async function retirerFichierDrive(id: string): Promise<{ erreur?: string }> {
  const a = await accesDrive().catch(() => null)
  if (!a || typeof id !== 'string' || !/^[A-Za-z0-9_-]{10,}$/.test(id)) return { erreur: 'Ce fichier est introuvable.' }
  if (!(await driveDisponible(a.proprio))) return { erreur: 'Le Drive n’est pas connecté.' }
  // Moi : seulement sous « Clients Rubis ». Un client : seulement sous son dossier.
  const borne = a.client ? a : { ...a, client: 'moi', racine: await dossierParent(a.proprio) }
  if (!(await dansLaRacine(borne, id))) return { erreur: 'Ce fichier n’est pas dans un dossier de Rubis : retirez-le dans Drive.' }
  try {
    await corbeilleDrive(a.proprio, id)
    return {}
  } catch {
    return { erreur: 'Le fichier n’a pas pu être retiré. Réessayez.' }
  }
}
