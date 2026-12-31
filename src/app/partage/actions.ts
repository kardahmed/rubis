'use server'

import { aujourdhui } from '@/lib/calculs'
import { deposable, dossierDesign, estDossierDesign, pagePartagee } from '@/lib/depot-designer'
import { driveDisponible, noterErreurGoogle, origineSite } from '@/lib/donnees-drive'
import { corbeilleDrive, infosDrive, sessionEnvoiDrive } from '@/lib/google-api'
import type { FichierDrive, Visuel } from '@/lib/missions'
import { publicationsPartagees } from '@/lib/partage-publications'
import { adminClient } from '@/lib/supabase/admin'

// Le dépôt du designer (maquette validée le 22/12/2026), par le lien de la page Design, sans compte. Chaque fichier : une
// adresse d'envoi chez Google (le navigateur y envoie le fichier lui-même, sans passer par Rubis), puis Rubis le note sur
// le visuel, qui passe « À valider ». Rien ne se rafraîchit ici : la page du designer se recharge à la fin du dépôt.

const IMAGE_MAX = 30 * 1024 * 1024
const VIDEO_MAX = 4 * 1024 * 1024 * 1024
const PLUS_ACTIF = 'Ce lien n’est plus actif.'
const PLUS_ATTENDU = 'Ce visuel n’attend plus de fichiers.'

export type OuvertureDepot = { session: string; dossier: string } | { erreur: string }

export async function ouvrirDepot(d: { jeton: string; visuel: string; dossier: string; nom: string; type: string; taille: number }): Promise<OuvertureDepot> {
  const lu = await pagePartagee(d?.jeton)
  if (!lu) return { erreur: PLUS_ACTIF }
  if (!deposable(lu.page.visuels.find((v) => v.id === d.visuel))) return { erreur: PLUS_ATTENDU }
  const proprio = lu.page.user_id
  if (!(await driveDisponible(proprio))) return { erreur: 'Le dépôt n’est pas ouvert pour l’instant. Réessayez plus tard.' }
  const type = String(d.type ?? '')
  const taille = Number(d.taille)
  const genre = type.startsWith('video/') ? 'video' : type.startsWith('image/') ? 'image' : null
  if (!genre) return { erreur: 'Déposez des images ou des vidéos.' }
  if (!Number.isFinite(taille) || taille <= 0) return { erreur: 'Ce fichier est vide.' }
  if (genre === 'image' && taille > IMAGE_MAX) return { erreur: 'L’image dépasse 30 Mo : Meta la refuse.' }
  if (genre === 'video' && taille > VIDEO_MAX) return { erreur: 'La vidéo dépasse 4 Go : Meta la refuse.' }
  try {
    const dossier = await dossierDesign(proprio, lu.mission, typeof d.dossier === 'string' ? d.dossier : '')
    const session = await sessionEnvoiDrive(proprio, { nom: String(d.nom ?? '').slice(0, 200) || genre, type, taille, dossier }, await origineSite())
    return { session, dossier }
  } catch (e) {
    await noterErreurGoogle(proprio, e).catch(() => {})
    return { erreur: 'Le dépôt n’a pas pu commencer. Réessayez.' }
  }
}

// Le fichier arrivé chez Google, noté sur le visuel s'il est bien dans le dossier Design du projet. Le premier fichier d'un
// dépôt (le visuel n'était pas encore « À valider ») remplace ceux d'avant : un dépôt après une retouche repart de zéro, et
// les anciens fichiers partent à la corbeille du Drive (22/12/2026).
export async function enregistrerDepot(d: { jeton: string; visuel: string; fichier: string; largeur: number | null; hauteur: number | null }): Promise<{ erreur?: string }> {
  const lu = await pagePartagee(d?.jeton)
  if (!lu) return { erreur: PLUS_ACTIF }
  const v = lu.page.visuels.find((x) => x.id === d.visuel)
  if (!deposable(v)) return { erreur: PLUS_ATTENDU }
  const id = typeof d.fichier === 'string' && /^[A-Za-z0-9_-]{10,120}$/.test(d.fichier) ? d.fichier : null
  if (!id) return { erreur: 'Ce fichier est introuvable.' }
  const proprio = lu.page.user_id
  try {
    const f = await infosDrive(proprio, id)
    const parent = f.parents?.[0] ? await infosDrive(proprio, f.parents[0]).catch(() => null) : null
    if (f.trashed || !parent || !estDossierDesign(parent, lu.mission.id)) return { erreur: 'Ce fichier n’est pas dans le dossier du projet.' }
    const dimension = (n: unknown) => (typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 20000 ? n : null)
    const jour = aujourdhui()
    const fichier: FichierDrive = { id: f.id, nom: f.name.slice(0, 200), type: f.mimeType.slice(0, 100), le: jour, dossier: parent.id, largeur: dimension(d.largeur), hauteur: dimension(d.hauteur) }
    const premier = v.statut !== 'avalider'
    const visuel: Visuel = { ...v, statut: 'avalider', fichiers: premier ? [fichier] : [...v.fichiers.filter((x) => x.id !== f.id), fichier].slice(-20), depose_le: jour }
    const admin = adminClient()
    const { error } = await admin
      .from('mission_pages')
      .update({ visuels: lu.page.visuels.map((x) => (x.id === v.id ? visuel : x)) })
      .eq('id', lu.page.id)
    if (error) return { erreur: 'Le fichier est arrivé, mais n’a pas pu être noté. Réessayez.' }
    if (premier) await Promise.all(v.fichiers.filter((x) => x.id !== f.id).map((x) => corbeilleDrive(proprio, x.id).catch(() => null)))
    // Le journal du visuel (de mon côté) : il passe « À valider ».
    if (premier) await admin.from('mission_journal').insert({ user_id: proprio, mission_id: lu.mission.id, page_id: lu.page.id, element: v.id, quoi: 'statut', avant: v.statut, apres: 'avalider', texte: '', le: new Date().toISOString() })
    return {}
  } catch (e) {
    await noterErreurGoogle(proprio, e).catch(() => {})
    return { erreur: 'Le fichier n’a pas pu être noté. Réessayez.' }
  }
}

// Le community manager a publié (maquette validée le 22/12/2026) : la publication passe « Publiée », avec le lien du post
// s'il le colle. Le journal de la publication le note, de mon côté.
export async function marquerPubliee(d: { jeton: string; publication: string; lien: string }): Promise<{ erreur?: string }> {
  const lu = await publicationsPartagees(d?.jeton)
  if (!lu) return { erreur: PLUS_ACTIF }
  const p = lu.page.publications.find((x) => x.id === d.publication && x.diffusion === 'organique' && x.envoi !== 'auto')
  if (!p) return { erreur: 'Cette publication est introuvable.' }
  if (p.statut === 'publiee') return {}
  const lien = String(d.lien ?? '').trim().slice(0, 500)
  if (lien && !/^https?:\/\/\S+$/i.test(lien)) return { erreur: 'Collez le lien complet du post, qui commence par https://' }
  const publiee = { ...p, statut: 'publiee' as const, lien_post: lien || p.lien_post, publiee_le: aujourdhui() }
  const admin = adminClient()
  const { error } = await admin
    .from('mission_pages')
    .update({ publications: lu.page.publications.map((x) => (x.id === p.id ? publiee : x)) })
    .eq('id', lu.page.id)
  if (error) return { erreur: 'La publication n’a pas pu être marquée. Réessayez.' }
  await admin.from('mission_journal').insert({ user_id: lu.page.user_id, mission_id: lu.page.mission_id, page_id: lu.page.id, element: p.id, quoi: 'statut', avant: p.statut, apres: 'publiee', texte: 'cm', le: new Date().toISOString() })
  return {}
}
