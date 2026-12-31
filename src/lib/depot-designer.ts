import { dossierClient, driveDisponible } from './donnees-drive'
import { DOSSIER, chercherDossierDrive, creerDossierDrive, infosDrive, type InfosDrive } from './google-api'
import { versVisuels, type Visuel } from './missions'
import { adminClient, adminPret } from './supabase/admin'

// Le dépôt du designer (maquette validée le 22/12/2026) : par le lien de la page Design, sans compte, il dépose les fichiers
// d'un visuel ; ils vont dans le Drive, dans Clients Rubis / le client / le projet / Design. Tout se vérifie ici avec la clé
// secrète du serveur, d'après le lien : sa page, son projet, et le dossier marqué de ce projet.
// Ce fichier ne s'importe que depuis une action serveur, une route ou une page du serveur.

export type PagePartagee = {
  page: { id: string; user_id: string; visuels: Visuel[] }
  mission: { id: string; nom: string; client_id: string }
}

// La page Design de ce lien, avec son projet. Rien si le lien n'existe plus ou si la page est annulée ou partie ailleurs.
export async function pagePartagee(jeton: unknown): Promise<PagePartagee | null> {
  if (!adminPret() || typeof jeton !== 'string' || !/^[A-Za-z0-9_-]{20,64}$/.test(jeton)) return null
  const admin = adminClient()
  const { data: p } = await admin.from('mission_pages').select('id, mission_id, user_id, genre, suivi, visuels').eq('partage', jeton).maybeSingle()
  const page = p as { id: string; mission_id: string; user_id: string; genre: string; suivi: string | null; visuels: unknown } | null
  if (!page || page.genre !== 'design' || page.suivi) return null
  const { data: m } = await admin.from('missions').select('id, nom, client_id, user_id').eq('id', page.mission_id).maybeSingle()
  const mission = m as { id: string; nom: string; client_id: string; user_id: string } | null
  if (!mission || mission.user_id !== page.user_id) return null
  return { page: { id: page.id, user_id: page.user_id, visuels: versVisuels(page.visuels) }, mission: { id: mission.id, nom: mission.nom, client_id: mission.client_id } }
}

// Un visuel qui prend des fichiers : ni livré, ni annulé, ni parti dans un autre projet. « À valider » en prend encore :
// les fichiers d'un même dépôt arrivent l'un après l'autre.
export const deposable = (v: Visuel | undefined): v is Visuel => Boolean(v && !v.suivi && v.statut !== 'livre')

// Le dépôt est-il ouvert pour ce lien ? (Drive connecté chez moi.)
export async function depotOuvert(jeton: string): Promise<boolean> {
  const lu = await pagePartagee(jeton)
  return Boolean(lu && (await driveDisponible(lu.page.user_id)))
}

const marque = (missionId: string, dossier: 'projet' | 'design' | 'videos') => ({ rubisProjet: missionId, rubisDossier: dossier })
export const estDossierDesign = (f: InfosDrive | null, missionId: string) =>
  Boolean(f && !f.trashed && f.mimeType === DOSSIER && f.appProperties?.rubisProjet === missionId && f.appProperties?.rubisDossier === 'design')

// Le dossier Design du projet : celui d'un fichier précédent du même dépôt (vérifié par sa marque), sinon retrouvé par sa
// marque dans le dossier du projet, sinon créé. Le dossier du client se crée s'il n'existe pas (et se partage avec son
// email, comme partout dans Rubis).
export async function dossierDesign(proprio: string, mission: PagePartagee['mission'], precedent: string): Promise<string> {
  if (/^[A-Za-z0-9_-]{10,120}$/.test(precedent)) {
    const f = await infosDrive(proprio, precedent).catch(() => null)
    if (f && estDossierDesign(f, mission.id)) return f.id
  }
  const client = await dossierClient(proprio, mission.client_id)
  const projet = (await chercherDossierDrive(proprio, client, marque(mission.id, 'projet'))) ?? (await creerDossierDrive(proprio, mission.nom, client, marque(mission.id, 'projet'))).id
  return (await chercherDossierDrive(proprio, projet, marque(mission.id, 'design'))) ?? (await creerDossierDrive(proprio, 'Design', projet, marque(mission.id, 'design'))).id
}

// Le dossier Vidéos du projet (maquette validée le 31/12/2026) : les vidéos finales, à côté de Design. Retrouvé par sa marque
// dans le dossier du projet, sinon créé (le dossier du client et celui du projet aussi, s'ils n'existent pas).
export const estDossierVideos = (f: InfosDrive | null, missionId: string) =>
  Boolean(f && !f.trashed && f.mimeType === DOSSIER && f.appProperties?.rubisProjet === missionId && f.appProperties?.rubisDossier === 'videos')

export async function dossierVideos(proprio: string, mission: PagePartagee['mission']): Promise<string> {
  const client = await dossierClient(proprio, mission.client_id)
  const projet = (await chercherDossierDrive(proprio, client, marque(mission.id, 'projet'))) ?? (await creerDossierDrive(proprio, mission.nom, client, marque(mission.id, 'projet'))).id
  return (await chercherDossierDrive(proprio, projet, marque(mission.id, 'videos'))) ?? (await creerDossierDrive(proprio, 'Vidéos', projet, marque(mission.id, 'videos'))).id
}
