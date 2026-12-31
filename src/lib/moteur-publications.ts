import type { SupabaseClient } from '@supabase/supabase-js'
import { aujourdhui } from './calculs'
import { contenusDesPages, metaDeLaConnexion, pagesDuClient } from './donnees-envoi-publications'
import { emailPret, envoyerEmail } from './email'
import { fichiersDuContenu, instantPrevu, partSeule, texteEnvoi, verifierEnvoi, type ContexteEnvoi } from './envoi-publications'
import { SITE, adresseMedia } from './media-publications'
import { dechiffrer, metaPret } from './meta-cle'
import * as vraiMeta from './meta-publications'
import { nomPlateforme, versPublications, versVideos, versVisuels, type FichierDrive, type FichierVideo, type Publication } from './missions'
import { adminClient, adminPret } from './supabase/admin'

// Le moteur de l'envoi automatique (maquette validée le 31/12/2026). Appelé par la tâche planifiée (toutes les cinq minutes),
// sans personne de connecté : il cherche les publications organiques « Programmées » en « Automatique » dont l'heure
// approche, dépose leur média chez Meta un peu avant, puis les publie à l'heure, sur Instagram et sur la page Facebook.
//
// Jamais deux fois le même post : chaque envoi (une publication, une plateforme, une heure) a une seule ligne en cours ou
// réussie dans « publication_envois » (index unique), tenue par un seul passage à la fois (un bail, rafraîchi tant qu'il
// travaille). Chaque étape s'écrit avant l'appel à Meta qui la suit : si le serveur s'arrête au milieu (un déploiement), le
// passage suivant reprend où c'en était, et regarde d'abord chez Meta si la publication est déjà partie.
// Ce fichier ne s'importe que côté serveur.

// Les appels à Meta : le vrai module. Un essai (hors production) peut le remplacer par un faux le temps d'un passage.
type Api = typeof vraiMeta
let meta: Api = vraiMeta
type AccesPage = vraiMeta.AccesPage

type Reseau = 'instagram' | 'facebook'
type Etape = 'depart' | 'media' | 'publication'
type Objets = { conteneur?: string; photos?: string[]; video?: string; adresse?: string; fini?: boolean; demande_le?: string }
export type EnvoiLigne = {
  id: string
  user_id: string
  mission_id: string
  page_id: string
  publication: string
  plateforme: Reseau
  prevu_le: string
  etat: 'encours' | 'ok' | 'echec' | 'annule'
  etape: Etape
  objets: Objets
  essais: number
  verrou_le: string | null
  debut: string
  fin: string | null
  post_id: string
  lien: string
  erreur: string
}
export const CHAMPS_ENVOI = 'id,user_id,mission_id,page_id,publication,plateforme,prevu_le,etat,etape,objets,essais,verrou_le,debut,fin,post_id,lien,erreur'
const TABLE = 'publication_envois'

// On prépare jusqu'à douze minutes avant l'heure (le média est alors chez Meta, prêt) ; on publie à l'heure, à 45 secondes
// près ; passé une heure de retard, plus rien ne part tout seul. Un bail dure six minutes sans nouvelles.
const AVANCE = 12 * 60_000
const TOLERANCE = 45_000
const RETARD_MAX = 60 * 60_000
const BAIL = 6 * 60_000
const ESSAIS_MAX = 3
const TROP_TARD = 'L’heure est passée sans que Rubis ait pu envoyer'

type PageLue = { id: string; mission_id: string; user_id: string; publications: unknown }
type Due = { page: PageLue; p: Publication; prevu: Date }
type Contexte = { proprio: string; mission: { id: string; nom: string; client_id: string }; acces: AccesPage; fichiers: (FichierDrive | FichierVideo)[]; texte: string; titre: string }
type Tache = { due: Due; ligne: EnvoiLigne; c: Contexte; fini: boolean; pasAvant: number; force: boolean }
type Genre = 'reel' | 'video' | 'story-video' | 'story-image' | 'post' | 'carrousel'

const maintenant = () => new Date().toISOString()
const pause = (ms: number) => new Promise((fin) => setTimeout(fin, ms))
const cleDe = (page: string, publication: string, prevu: number) => `${page}|${publication}|${prevu}`

function genreDe(p: Publication, fichiers: (FichierDrive | FichierVideo)[]): Genre {
  const video = fichiers[0]?.type.startsWith('video/')
  if (p.format === 'Reel') return 'reel'
  if (p.format === 'Vidéo') return 'video'
  if (p.format === 'Story') return video ? 'story-video' : 'story-image'
  if (p.format === 'Carrousel') return 'carrousel'
  return 'post'
}

// Écrit ce qui change sur la ligne, et rafraîchit son bail tant qu'elle est en cours.
async function maj(admin: SupabaseClient, l: EnvoiLigne, champs: Partial<EnvoiLigne>) {
  Object.assign(l, champs)
  const encours = l.etat === 'encours'
  l.verrou_le = encours ? maintenant() : null
  await admin
    .from(TABLE)
    .update({ ...champs, verrou_le: l.verrou_le, ...(encours ? {} : { fin: l.fin ?? maintenant() }) })
    .eq('id', l.id)
}

// ---------- Ce qu'il faut pour envoyer une publication ----------

// Le projet, la page Facebook et son jeton, le compte Instagram, les fichiers et le texte. Une phrase à la place : ce qui
// empêche l'envoi (les mêmes vérifications que la fenêtre, refaites au moment de partir).
async function contexteDe(admin: SupabaseClient, due: Due): Promise<Contexte | string> {
  const proprio = due.page.user_id
  const [{ data: m }, { data: autres }, { data: connexion }] = await Promise.all([
    admin.from('missions').select('id,nom,client_id,user_id').eq('id', due.page.mission_id).maybeSingle(),
    admin.from('mission_pages').select('id,genre,suivi,videos,visuels').eq('mission_id', due.page.mission_id),
    admin.from('meta_connexions').select('accordees,expire_le').eq('user_id', proprio).maybeSingle(),
  ])
  const mission = m as { id: string; nom: string; client_id: string; user_id: string } | null
  if (!mission || mission.user_id !== proprio) return 'Le projet est introuvable'
  const pagesProjet = ((autres ?? []) as { id: string; genre: string; suivi: string | null; videos: unknown; visuels: unknown }[]).map((x) => ({
    id: x.id,
    genre: x.genre as 'creatives' | 'design',
    suivi: x.suivi as 'reattribuee' | 'annulee' | null,
    videos: versVideos(x.videos),
    visuels: versVisuels(x.visuels),
  }))
  const ctx: ContexteEnvoi = {
    meta: metaDeLaConnexion(connexion as { accordees: string[]; expire_le: string | null } | null),
    pages: await pagesDuClient(mission.client_id, { base: admin, proprio }),
    contenus: contenusDesPages(pagesProjet),
    jour: aujourdhui(),
  }
  const p = due.p
  const cle = p.contenu ? `${p.contenu.genre}:${p.contenu.page}:${p.contenu.id}` : ''
  const { manque, page } = verifierEnvoi(ctx, { ...p, contenu: cle })
  if (manque.length || !page) return manque[0] ? `${manque[0].quoi} : ${manque[0].detail}` : 'Page Facebook introuvable'
  const { data: garde } = await admin.from('meta_jetons').select('jeton').eq('user_id', proprio).maybeSingle()
  const jeton = garde ? dechiffrer(String((garde as { jeton: string }).jeton)) : null
  if (!jeton) return 'Connexion Meta : Meta n’est pas connecté'
  let acces: AccesPage
  try {
    acces = await meta.accesPage(jeton, page.id)
  } catch (e) {
    return meta.raisonMeta(e)
  }
  if (p.plateformes.includes('instagram') && !acces.instagram) return 'Instagram : Pas relié à la page Facebook'
  // Le titre du contenu, pour le dire dans l'e-mail d'un échec.
  const source = pagesProjet.find((x) => x.id === p.contenu?.page)
  const rang = p.contenu?.genre === 'visuel' ? (source?.visuels.findIndex((v) => v.id === p.contenu?.id) ?? -1) : -1
  const titre = (p.contenu?.genre === 'video' ? source?.videos.find((v) => v.id === p.contenu?.id)?.titre : rang >= 0 ? `Visuel ${rang + 1}` : '') || p.format || 'Publication'
  return { proprio, mission: { id: mission.id, nom: mission.nom, client_id: mission.client_id }, acces, fichiers: fichiersDuContenu(ctx.contenus[cle]), texte: texteEnvoi(p), titre }
}

// La publication est-elle toujours à envoyer, telle quelle ? (Relue juste avant de publier : je peux l'avoir déplacée,
// repassée à la main ou supprimée entre-temps.)
async function toujoursDue(admin: SupabaseClient, t: Tache): Promise<boolean> {
  const { data } = await admin.from('mission_pages').select('publications,suivi').eq('id', t.due.page.id).maybeSingle()
  const lue = data as { publications: unknown; suivi: string | null } | null
  if (!lue || lue.suivi) return false
  const p = versPublications(lue.publications).find((x) => x.id === t.due.p.id)
  return Boolean(p && partSeule(p) && p.statut === 'programmee' && instantPrevu(p.date, p.heure)?.getTime() === t.due.prevu.getTime())
}

// ---------- Les issues ----------

async function noterJournal(admin: SupabaseClient, t: Pick<Tache, 'due'>, apres: 'publiee' | 'echec', texte: string) {
  await admin
    .from('mission_journal')
    .insert({ user_id: t.due.page.user_id, mission_id: t.due.page.mission_id, page_id: t.due.page.id, element: t.due.p.id, quoi: 'statut', avant: 'programmee', apres, texte: texte.slice(0, 2000), le: maintenant() })
}

const echapper = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

// Un envoi qui échoue : la raison sur la ligne et dans le journal de la publication, et un e-mail pour moi (proposition
// validée le 31/12/2026). Rien ne repart tout seul : « Réessayer » ou « Passer à la main », dans la fenêtre.
async function echouer(admin: SupabaseClient, due: Due, plateformes: Reseau[], raison: string, projet?: { nom: string; client_id: string; titre: string }, email = true) {
  const propre = raison.replace(/\s+/g, ' ').trim().slice(0, 500) || 'Erreur inconnue'
  const ou = plateformes.map(nomPlateforme).join(', ')
  await noterJournal(admin, { due }, 'echec', `${ou} : ${propre}`).catch(() => null)
  // Un essai que je viens de relancer moi-même : je vois le résultat à l'écran, pas besoin d'e-mail.
  if (!email || !emailPret()) return
  try {
    const email = (await admin.auth.admin.getUserById(due.page.user_id)).data.user?.email
    if (!email) return
    const quand = `${due.p.date?.slice(8, 10)}/${due.p.date?.slice(5, 7)} à ${due.p.heure}`
    const quoi = [projet?.titre, projet?.nom].filter(Boolean).join(', ')
    const lien = projet ? `${SITE}/clients/${projet.client_id}/projets/${due.page.mission_id}/publication?page=${due.page.id}&id=${due.p.id}` : SITE
    const lignes = [`${ou}, prévue le ${quand}${quoi ? ` (${quoi})` : ''}.`, `Raison : ${propre}`, 'Ouvre la publication pour réessayer ou la passer à la main.']
    await envoyerEmail({
      a: email,
      nom: 'Rubis',
      sujet: `Une publication n’est pas partie${projet?.titre ? ` : ${projet.titre}` : ''}`,
      texte: `${lignes.join('\n')}\n${lien}`,
      html: `${lignes.map((l) => `<p>${echapper(l)}</p>`).join('')}<p><a href="${echapper(lien)}">Ouvrir la publication</a></p>`,
    })
  } catch {
    // L'e-mail est un confort : son échec ne change rien à l'envoi.
  }
}

// Une plateforme est partie. Quand toutes le sont : la publication passe « Publiée », avec son jour et le lien du post
// (celui de la première plateforme cochée), et le journal dit « Publiée par Rubis ».
async function reussir(admin: SupabaseClient, t: Tache, post: string, lien: string) {
  await maj(admin, t.ligne, { etat: 'ok', post_id: post.slice(0, 120), lien: lien.slice(0, 500), fin: maintenant(), erreur: '' })
  t.fini = true
  await cloturer(admin, t.due)
}

async function cloturer(admin: SupabaseClient, due: Due) {
  const reseaux = due.p.plateformes.filter((x): x is Reseau => x !== 'tiktok')
  const { data } = await admin.from(TABLE).select('plateforme,lien,etat').eq('page_id', due.page.id).eq('publication', due.p.id).eq('prevu_le', due.prevu.toISOString()).eq('etat', 'ok')
  const faites = (data ?? []) as { plateforme: Reseau; lien: string }[]
  if (!reseaux.length || !reseaux.every((r) => faites.some((f) => f.plateforme === r))) return
  const lien = reseaux.map((r) => faites.find((f) => f.plateforme === r)?.lien ?? '').find(Boolean) ?? ''
  const { data: notee } = await admin.rpc('publication_noter', { p_page: due.page.id, p_publication: due.p.id, p_champs: { statut: 'publiee', publiee_le: aujourdhui(), ...(lien ? { lien_post: lien } : {}) } })
  if (notee) await noterJournal(admin, { due }, 'publiee', 'rubis').catch(() => null)
}

// ---------- Les étapes d'un envoi ----------

const adresse = (c: Contexte, f: FichierDrive | FichierVideo, largeur = 1440) => adresseMedia({ proprio: c.proprio, fichier: f.id, type: f.type, nom: f.nom, largeur })

// 1. Déposer le média chez Meta, sans rien publier.
async function preparer(admin: SupabaseClient, t: Tache) {
  const { ligne: l, c } = t
  const a = c.acces
  const genre = genreDe(t.due.p, c.fichiers)
  const f = c.fichiers[0]
  if (l.plateforme === 'instagram') {
    let conteneur: string
    if (genre === 'reel' || genre === 'video') conteneur = await meta.igConteneur(a, { media_type: 'REELS', video_url: adresse(c, f), caption: c.texte, share_to_feed: true })
    else if (genre === 'story-video') conteneur = await meta.igConteneur(a, { media_type: 'STORIES', video_url: adresse(c, f) })
    else if (genre === 'story-image') conteneur = await meta.igConteneur(a, { media_type: 'STORIES', image_url: adresse(c, f) })
    else if (genre === 'post') conteneur = await meta.igConteneur(a, { image_url: adresse(c, f), caption: c.texte })
    else {
      const enfants: string[] = []
      for (const x of c.fichiers) enfants.push(await meta.igConteneur(a, { image_url: adresse(c, x), is_carousel_item: true }))
      conteneur = await meta.igConteneur(a, { media_type: 'CAROUSEL', children: enfants.join(','), caption: c.texte })
    }
    return maj(admin, l, { etape: 'media', objets: { conteneur } })
  }
  if (genre === 'post' || genre === 'carrousel' || genre === 'story-image') {
    const photos: string[] = []
    for (const x of genre === 'story-image' ? [f] : c.fichiers) photos.push(await meta.fbPhoto(a, adresse(c, x, 2048)))
    return maj(admin, l, { etape: 'media', objets: { photos } })
  }
  if (genre === 'reel' || genre === 'story-video') {
    // L'envoi déjà ouvert à un passage d'avant : la vidéo est peut-être arrivée, sinon on la redonne.
    let video = l.objets.video
    let ou = l.objets.adresse
    if (video && (await meta.fbEtatVideo(a, video).catch(() => null))?.envoi === 'complete') return maj(admin, l, { etape: 'media' })
    if (!video || !ou) {
      const ouvert = await meta.fbOuvrir(a, genre === 'reel' ? 'video_reels' : 'video_stories')
      video = ouvert.video
      ou = ouvert.adresse
      await maj(admin, l, { objets: { video, adresse: ou } })
    }
    await meta.fbDonner(a, ou, adresse(c, f))
    return maj(admin, l, { etape: 'media' })
  }
  // Une vidéo Facebook part en un seul appel, à l'heure : rien à déposer avant.
  return maj(admin, l, { etape: 'media' })
}

// 2. Meta a-t-il fini de recevoir le média ?
async function estPret(t: Tache): Promise<boolean> {
  const { ligne: l, c } = t
  if (l.plateforme === 'instagram') {
    const e = await meta.igEtat(c.acces, l.objets.conteneur ?? '')
    if (e.code === 'FINISHED' || e.code === 'PUBLISHED') return true
    if (e.code === 'IN_PROGRESS') return false
    throw new Error(`Instagram refuse le média${e.detail ? ` : ${e.detail}` : e.code === 'EXPIRED' ? ' : il a attendu plus de 24 h' : ''}`)
  }
  if (!l.objets.video) return true
  const e = await meta.fbEtatVideo(c.acces, l.objets.video)
  if (e.erreur || e.video === 'error') throw new Error(`Facebook refuse la vidéo${e.erreur ? ` : ${e.erreur}` : ''}`)
  return e.envoi === 'complete'
}

// Un Reel Facebook est « publié » quand Facebook a fini de le traiter : on le suit jusque-là.
async function suivreReel(admin: SupabaseClient, t: Tache): Promise<boolean> {
  const video = t.ligne.objets.video ?? ''
  const e = await meta.fbEtatVideo(t.c.acces, video)
  if (e.erreur || e.video === 'error') throw new Error(`Facebook refuse la vidéo${e.erreur ? ` : ${e.erreur}` : ''}`)
  if (e.publication !== 'complete') return false
  await reussir(admin, t, video, `https://www.facebook.com/reel/${video}`)
  return true
}

// 3. Publier. L'étape s'écrit d'abord, et un seul passage peut la franchir.
async function publier(admin: SupabaseClient, t: Tache): Promise<boolean> {
  const { ligne: l, c } = t
  const a = c.acces
  const objets: Objets = { ...l.objets, demande_le: maintenant() }
  const { data: prise } = await admin.from(TABLE).update({ etape: 'publication', objets, verrou_le: maintenant() }).eq('id', l.id).eq('etat', 'encours').eq('etape', 'media').select('id')
  if (!prise?.length) {
    // Un autre passage l'a franchie : celui-ci s'arrête là.
    t.fini = true
    return true
  }
  l.etape = 'publication'
  l.objets = objets
  return envoyer(admin, t, a)
}

async function envoyer(admin: SupabaseClient, t: Tache, a: AccesPage): Promise<boolean> {
  const { ligne: l, c } = t
  const genre = genreDe(t.due.p, c.fichiers)
  if (l.plateforme === 'instagram') {
    const media = await meta.igPublier(a, l.objets.conteneur ?? '')
    await reussir(admin, t, media, await meta.igLien(a, media))
    return true
  }
  if (genre === 'post' || genre === 'carrousel') {
    const post = await meta.fbPost(a, c.texte, l.objets.photos ?? [])
    await reussir(admin, t, post, (await meta.fbLien(a, post)) || `https://www.facebook.com/${post}`)
    return true
  }
  if (genre === 'story-image' || genre === 'story-video') {
    const post = genre === 'story-image' ? await meta.fbStoryPhoto(a, l.objets.photos?.[0] ?? '') : await meta.fbFinirStory(a, l.objets.video ?? '')
    const lien = (await meta.fbStories(a).catch(() => [])).find((s) => s.post === post)?.lien ?? ''
    await reussir(admin, t, post, lien)
    return true
  }
  if (genre === 'reel') {
    await meta.fbFinirReel(a, l.objets.video ?? '', c.texte)
    await maj(admin, l, { objets: { ...l.objets, fini: true } })
    return suivreReel(admin, t)
  }
  const video = await meta.fbVideo(a, adresse(c, c.fichiers[0]), c.texte)
  await reussir(admin, t, video, (await meta.fbLien(a, video)) || `https://www.facebook.com/${a.page}/videos/${video}`)
  return true
}

// Une ligne restée à « publication » (le passage d'avant s'est arrêté au milieu) : d'abord regarder chez Meta si c'est
// parti, et ne republier que si ce ne l'est pas.
async function reprendre(admin: SupabaseClient, t: Tache): Promise<boolean> {
  const { ligne: l, c } = t
  const a = c.acces
  const genre = genreDe(t.due.p, c.fichiers)
  const depuis = new Date(l.objets.demande_le ?? l.debut).getTime() - 60_000
  if (l.plateforme === 'instagram') {
    const e = await meta.igEtat(a, l.objets.conteneur ?? '')
    if (e.code === 'IN_PROGRESS') return false
    if (e.code === 'FINISHED') return envoyer(admin, t, a)
    if (e.code !== 'PUBLISHED') throw new Error(`Instagram refuse le média${e.detail ? ` : ${e.detail}` : ''}`)
    const partie = (await meta.igRecentes(a).catch(() => [])).find((m) => m.le >= depuis)
    await reussir(admin, t, partie?.id ?? '', partie?.lien ?? '')
    return true
  }
  if (genre === 'reel') {
    if (l.objets.fini) return suivreReel(admin, t)
    if ((await meta.fbEtatVideo(a, l.objets.video ?? '')).publication === 'complete') return suivreReel(admin, t)
    return envoyer(admin, t, a)
  }
  // Si Meta ne laisse pas regarder, on ne republie pas à l'aveugle : l'envoi s'arrête avec la raison, et c'est moi qui décide.
  if (genre === 'story-image' || genre === 'story-video') {
    const media = genre === 'story-image' ? l.objets.photos?.[0] : l.objets.video
    const partie = (await meta.fbStories(a)).find((s) => s.media === media)
    if (partie) {
      await reussir(admin, t, partie.post, partie.lien)
      return true
    }
    return envoyer(admin, t, a)
  }
  const texte = c.texte.trim()
  if (genre === 'video') {
    // Une vidéo déposée n'apparaît dans les posts qu'une fois traitée : on la cherche parmi les vidéos de la page.
    const deposee = (await meta.fbVideosRecentes(a)).find((v) => v.le >= depuis && v.texte.trim() === texte)
    if (deposee) {
      await reussir(admin, t, deposee.id, deposee.lien || `https://www.facebook.com/${a.page}/videos/${deposee.id}`)
      return true
    }
    return envoyer(admin, t, a)
  }
  const partie = (await meta.fbRecents(a)).find((p) => p.le >= depuis && p.texte.trim() === texte)
  if (partie) {
    await reussir(admin, t, partie.id, (await meta.fbLien(a, partie.id)) || `https://www.facebook.com/${partie.id}`)
    return true
  }
  return envoyer(admin, t, a)
}

// Fait avancer un envoi d'autant d'étapes que possible. Vrai : il n'y a plus rien à faire dessus pendant ce passage.
async function avancer(admin: SupabaseClient, t: Tache): Promise<boolean> {
  const l = t.ligne
  try {
    if (l.etape === 'publication') {
      const fait = await reprendre(admin, t)
      if (!fait) t.pasAvant = Date.now() + 10000
      return fait
    }
    if (l.etape === 'depart') await preparer(admin, t)
    if (!(await estPret(t))) {
      t.pasAvant = Date.now() + 8000
      return false
    }
    const reste = t.due.prevu.getTime() - TOLERANCE - Date.now()
    if (reste > 0) {
      // Prête, en avance : elle attend son heure.
      t.pasAvant = Date.now() + Math.min(reste, 15000)
      return false
    }
    if (!(await toujoursDue(admin, t))) {
      await maj(admin, l, { etat: 'annule', fin: maintenant() })
      return true
    }
    // Reprise après un long arrêt : passé une heure de retard, elle ne part plus sans moi.
    if (!t.force && Date.now() - t.due.prevu.getTime() > RETARD_MAX) throw new Error(TROP_TARD)
    const fait = await publier(admin, t)
    if (!fait) t.pasAvant = Date.now() + 10000
    return fait
  } catch (e) {
    if (meta.passagere(e) && l.essais + 1 < ESSAIS_MAX) {
      await maj(admin, l, { essais: l.essais + 1 })
      t.pasAvant = Date.now() + 20000 * l.essais
      return false
    }
    const raison = meta.raisonMeta(e)
    await maj(admin, l, { etat: 'echec', erreur: raison.slice(0, 500), fin: maintenant() })
    await echouer(admin, t.due, [l.plateforme], raison, { nom: t.c.mission.nom, client_id: t.c.mission.client_id, titre: t.c.titre }, !t.force)
    return true
  }
}

// ---------- Prendre un envoi ----------

// La ligne de cet envoi pour ce passage : une nouvelle, ou celle en cours que personne ne tient. Rien si elle est déjà
// partie, si un autre passage la tient, ou si elle a échoué (elle attend alors « Réessayer »).
async function reclamer(admin: SupabaseClient, due: Due, plateforme: Reseau, force: boolean): Promise<EnvoiLigne | 'tard' | null> {
  const prevu = due.prevu.toISOString()
  const { data } = await admin.from(TABLE).select(CHAMPS_ENVOI).eq('page_id', due.page.id).eq('publication', due.p.id).eq('plateforme', plateforme).eq('prevu_le', prevu).order('debut', { ascending: false }).limit(5)
  const lignes = (data ?? []) as unknown as EnvoiLigne[]
  if (lignes.some((l) => l.etat === 'ok')) return null
  const encours = lignes.find((l) => l.etat === 'encours')
  if (encours) {
    if (encours.verrou_le && Date.now() - new Date(encours.verrou_le).getTime() < BAIL) return null
    const bail = admin.from(TABLE).update({ verrou_le: maintenant() }).eq('id', encours.id).eq('etat', 'encours')
    const { data: prise } = await (encours.verrou_le ? bail.eq('verrou_le', encours.verrou_le) : bail.is('verrou_le', null)).select(CHAMPS_ENVOI)
    return ((prise ?? []) as unknown as EnvoiLigne[])[0] ?? null
  }
  if (lignes[0]?.etat === 'echec') return null
  const tard = !force && Date.now() - due.prevu.getTime() > RETARD_MAX
  const { data: nouvelle, error } = await admin
    .from(TABLE)
    .insert({ user_id: due.page.user_id, mission_id: due.page.mission_id, page_id: due.page.id, publication: due.p.id, plateforme, prevu_le: prevu, ...(tard ? { etat: 'echec', erreur: TROP_TARD, fin: maintenant() } : { verrou_le: maintenant() }) })
    .select(CHAMPS_ENVOI)
    .single()
  // Un autre passage vient de la créer : il la tient.
  if (error || !nouvelle) return null
  return tard ? 'tard' : (nouvelle as unknown as EnvoiLigne)
}

// ---------- Le passage ----------

// « seulement » : une seule publication, tout de suite (« Réessayer »), même si son heure est passée depuis longtemps.
// « essai » : une base et un Meta factices, pour vérifier le moteur sans rien publier (jamais passé en production).
export async function envoyerPublications(budget = 270_000, seulement?: { page: string; publication: string }, essai?: { admin: SupabaseClient; meta: Api }): Promise<void> {
  if (!essai && (!adminPret() || !metaPret())) return
  const admin = essai?.admin ?? adminClient()
  meta = essai?.meta ?? vraiMeta
  const fin = Date.now() + budget
  let lecture = admin.from('mission_pages').select('id,mission_id,user_id,publications').eq('genre', 'publications').is('suivi', null)
  if (seulement) lecture = lecture.eq('id', seulement.page)
  const { data, error } = await lecture
  if (error) return
  const dues: Due[] = []
  for (const page of (data ?? []) as PageLue[])
    for (const p of versPublications(page.publications)) {
      if (!partSeule(p) || p.statut !== 'programmee' || (seulement && p.id !== seulement.publication)) continue
      const prevu = instantPrevu(p.date, p.heure)
      if (prevu && prevu.getTime() - Date.now() <= AVANCE) dues.push({ page, p, prevu })
    }
  dues.sort((a, b) => a.prevu.getTime() - b.prevu.getTime())

  // Les envois en cours qui ne correspondent plus à rien (publication déplacée, repassée à la main, supprimée) s'annulent.
  if (!seulement) {
    const attendues = new Set(dues.map((d) => cleDe(d.page.id, d.p.id, d.prevu.getTime())))
    const { data: ouvertes } = await admin.from(TABLE).select('id,page_id,publication,prevu_le,verrou_le').eq('etat', 'encours')
    for (const o of (ouvertes ?? []) as { id: string; page_id: string; publication: string; prevu_le: string; verrou_le: string | null }[]) {
      const tenue = o.verrou_le && Date.now() - new Date(o.verrou_le).getTime() < BAIL
      if (!tenue && !attendues.has(cleDe(o.page_id, o.publication, new Date(o.prevu_le).getTime()))) await admin.from(TABLE).update({ etat: 'annule', fin: maintenant(), verrou_le: null }).eq('id', o.id).eq('etat', 'encours')
    }
  }
  if (!dues.length) return

  // Chaque publication, plateforme par plateforme.
  const taches: Tache[] = []
  for (const due of dues) {
    const reseaux = due.p.plateformes.filter((x): x is Reseau => x !== 'tiktok')
    const lignes: EnvoiLigne[] = []
    const tard: Reseau[] = []
    for (const r of reseaux) {
      const l = await reclamer(admin, due, r, Boolean(seulement))
      if (l === 'tard') tard.push(r)
      else if (l) lignes.push(l)
    }
    if (tard.length) await echouer(admin, due, tard, TROP_TARD)
    if (!lignes.length) {
      // Tout est déjà parti, mais la publication n'a pas été notée (le passage d'avant s'est arrêté juste là).
      await cloturer(admin, due).catch(() => null)
      continue
    }
    const c = await contexteDe(admin, due).catch((e) => meta.raisonMeta(e))
    if (typeof c === 'string') {
      for (const l of lignes) await maj(admin, l, { etat: 'echec', erreur: c.slice(0, 500), fin: maintenant() })
      await echouer(admin, due, lignes.map((l) => l.plateforme), c, undefined, !seulement)
      continue
    }
    for (const l of lignes) taches.push({ due, ligne: l, c, fini: false, pasAvant: 0, force: Boolean(seulement) })
  }

  // On avance tout, puis on attend ce qui doit attendre (le traitement de Meta, l'heure), jusqu'au bout du temps donné.
  while (Date.now() < fin) {
    let prochain = Infinity
    for (const t of taches) {
      if (t.fini) continue
      if (t.pasAvant <= Date.now()) t.fini = await avancer(admin, t)
      if (!t.fini) prochain = Math.min(prochain, t.pasAvant)
    }
    const restantes = taches.filter((t) => !t.fini)
    if (!restantes.length) break
    const attente = Math.max(1000, Math.min(prochain - Date.now(), 15000))
    if (Date.now() + attente >= fin) break
    await pause(attente)
    // Le bail de ce qui attend se rafraîchit : personne d'autre ne le prend pendant ce passage.
    await admin.from(TABLE).update({ verrou_le: maintenant() }).in('id', restantes.map((t) => t.ligne.id)).eq('etat', 'encours')
  }
  // Ce qui n'est pas fini rend son bail : le passage suivant le reprend tout de suite.
  const laissees = taches.filter((t) => !t.fini).map((t) => t.ligne.id)
  if (laissees.length) await admin.from(TABLE).update({ verrou_le: null }).in('id', laissees).eq('etat', 'encours')
}
