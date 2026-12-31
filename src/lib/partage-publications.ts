import { versPublications, versVideos, versVisuels, type FichierDrive, type Plateforme, type Publication, type StatutPublication } from './missions'
import { pagePartagee } from './depot-designer'
import { videosPartagees } from './partage-monteur'
import { adminClient, adminPret } from './supabase/admin'

// Le lien du community manager (maquette validée le 22/12/2026) : la page Publications d'un projet, sans compte. Il voit ce
// qu'il doit publier (les publications organiques), télécharge le média, copie la légende, publie, puis colle le lien du
// post et la marque publiée. Tout se lit ici avec la clé secrète du serveur, d'après le lien.
// Ce fichier ne s'importe que depuis une action serveur, une route ou une page du serveur.

export type PublicationCm = {
  id: string
  date: string | null
  heure: string
  plateformes: Plateforme[]
  format: string
  titre: string
  legende: string
  lien: string
  // Les fichiers d'un visuel validé (Livré), ou la vidéo finale d'une vidéo (31/12/2026).
  fichiers: FichierDrive[]
  video: boolean
  statut: StatutPublication
  lien_post: string
  publiee_le: string | null
}

export type PagePublications = {
  page: { id: string; user_id: string; mission_id: string; publications: Publication[] }
  projet: string
  client: string
  liste: PublicationCm[]
}

export async function publicationsPartagees(jeton: unknown): Promise<PagePublications | null> {
  if (!adminPret() || typeof jeton !== 'string' || !/^[A-Za-z0-9_-]{20,64}$/.test(jeton)) return null
  const admin = adminClient()
  const { data: p } = await admin.from('mission_pages').select('id, mission_id, user_id, genre, suivi, publications').eq('partage', jeton).maybeSingle()
  const page = p as { id: string; mission_id: string; user_id: string; genre: string; suivi: string | null; publications: unknown } | null
  if (!page || page.genre !== 'publications' || page.suivi) return null
  const [{ data: m }, { data: autres }] = await Promise.all([
    admin.from('missions').select('id, nom, user_id, clients(nom)').eq('id', page.mission_id).maybeSingle(),
    admin.from('mission_pages').select('id, genre, suivi, videos, visuels').eq('mission_id', page.mission_id),
  ])
  const mission = m as { id: string; nom: string; user_id: string; clients: { nom: string } | { nom: string }[] | null } | null
  if (!mission || mission.user_id !== page.user_id) return null
  const pages = (autres ?? []) as { id: string; genre: string; suivi: string | null; videos: unknown; visuels: unknown }[]
  const publications = versPublications(page.publications)
  const liste: PublicationCm[] = []
  for (const x of publications) {
    // Ce que Rubis publie tout seul (31/12/2026) n'est plus à faire par le community manager.
    if (x.diffusion !== 'organique' || x.envoi === 'auto') continue
    const source = x.contenu ? pages.find((g) => g.id === x.contenu?.page) : undefined
    let titre = 'Publication'
    let fichiers: FichierDrive[] = []
    let video = false
    if (x.contenu?.genre === 'video' && source) {
      const v = versVideos(source.videos).find((y) => y.id === x.contenu?.id)
      if (v) {
        titre = v.titre
        video = true
        if (v.fichier) fichiers = [v.fichier]
      }
    }
    if (x.contenu?.genre === 'visuel' && source) {
      const visuels = versVisuels(source.visuels)
      const i = visuels.findIndex((y) => y.id === x.contenu?.id)
      if (i >= 0) {
        titre = `Visuel ${i + 1}`
        // Seulement les fichiers validés : le visuel est livré.
        if (visuels[i].statut === 'livre') fichiers = visuels[i].fichiers
      }
    }
    const legende = [x.legende, x.hashtags].filter(Boolean).join('\n\n')
    liste.push({ id: x.id, date: x.date, heure: x.heure, plateformes: x.plateformes, format: x.format, titre, legende, lien: x.lien, fichiers, video, statut: x.statut, lien_post: x.lien_post, publiee_le: x.publiee_le })
  }
  liste.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.heure.localeCompare(b.heure))
  const client = Array.isArray(mission.clients) ? (mission.clients[0]?.nom ?? '') : (mission.clients?.nom ?? '')
  return { page: { id: page.id, user_id: page.user_id, mission_id: page.mission_id, publications }, projet: mission.nom, client, liste }
}

// Les fichiers Drive qu'un lien sans compte peut voir ou télécharger : ceux des visuels de la page Design (designer),
// ceux des visuels livrés de ses publications (community manager), ou les vidéos finales de la page Stratégie créatives
// (monteur, 31/12/2026).
export async function fichiersDuLien(jeton: string): Promise<{ proprio: string; ids: Set<string> } | null> {
  const design = await pagePartagee(jeton)
  if (design) return { proprio: design.page.user_id, ids: new Set(design.page.visuels.flatMap((v) => v.fichiers.map((f) => f.id))) }
  const pub = await publicationsPartagees(jeton)
  if (pub) return { proprio: pub.page.user_id, ids: new Set(pub.liste.flatMap((x) => x.fichiers.map((f) => f.id))) }
  const monteur = await videosPartagees(jeton)
  if (monteur) return { proprio: monteur.page.user_id, ids: new Set(monteur.page.videos.flatMap((v) => (v.fichier && !v.suivi ? [v.fichier.id] : []))) }
  return null
}
