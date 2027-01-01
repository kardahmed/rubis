import { FORMATS_PUBLICATION, formatDuFichier, formeDuFormat, type EnvoiPublication, type FichierDrive, type FichierVideo, type Plateforme, type Publication } from './missions'

// L'envoi automatique des publications (maquette validée le 31/12/2026) : ce que Rubis vérifie avant de programmer, dit
// comme dans la fenêtre. Rien ici ne lit la base ni Meta : les mêmes règles servent à la fenêtre (dans le navigateur), à
// l'enregistrement et à l'envoi lui-même.

// Ce qu'il faut avoir accordé à Rubis chez Meta pour publier, par plateforme.
export const PERMIS_PUBLIER: Record<'facebook' | 'instagram', string[]> = {
  facebook: ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'],
  instagram: ['pages_show_list', 'pages_read_engagement', 'instagram_basic', 'instagram_content_publish'],
}

export type PageEnvoi = { id: string; nom: string; instagram: string }
// Un contenu du projet et son fichier : la vidéo finale d'une vidéo, les fichiers validés d'un visuel.
export type ContenuEnvoi = { genre: 'video'; fichier: FichierVideo | null; lien: string } | { genre: 'visuel'; livre: boolean; fichiers: FichierDrive[]; lien: string }
export type ContexteEnvoi = {
  // La connexion à Meta : sa fin (le jour), et ce qui est accordé pour publier.
  meta: { connecte: boolean; fin: string | null; facebook: boolean; instagram: boolean }
  // Les pages rattachées à ce client (ou à son groupe, ou à son agence).
  pages: PageEnvoi[]
  // Par contenu : « video:<page>:<id> » ou « visuel:<page>:<id> ».
  contenus: Record<string, ContenuEnvoi>
  jour: string
}
export type SaisieEnvoi = {
  contenu: string
  plateformes: Plateforme[]
  format: string
  date: string | null
  heure: string
  legende: string
  hashtags: string
  lien: string
  page_meta: string
}
// « dehors » : une vraie navigation du navigateur (le départ vers la fenêtre de Meta), jamais un préchargement.
export type Verif = { cle: string; ok: boolean; quoi: string; detail: string; action?: { label: string; href: string; dehors?: boolean } }

const META = '/mes-informations/meta'
const dateFr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const MO = 1024 * 1024
const estVideo = (f: { type: string }) => f.type.startsWith('video/')
const estImage = (f: { type: string }) => f.type.startsWith('image/')

// Le poids et la durée, dits simplement : « 38 Mo », « 1,2 Mo », « 41 s », « 2 min 05 ».
export const direPoids = (octets: number) => {
  const mo = octets / MO
  return mo >= 10 ? `${Math.round(mo)} Mo` : mo >= 0.1 ? `${mo.toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(octets / 1024))} Ko`
}
export const direDuree = (s: number) => (s < 90 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')}`)
const FORMES_VIDEO = { story: '9:16', portrait: '4:5', carré: '1:1', paysage: '16:9' } as const
const FORMES_IMAGE = { story: 'story 9:16', portrait: 'portrait 4:5', carré: 'carré 1:1', paysage: 'paysage 16:9' } as const
// « video-2.mp4 · 9:16 · 41 s · 38 Mo » ; « visuel-1.jpg · portrait 4:5 ».
export function direFichier(f: FichierDrive | FichierVideo, separateur = ' · ') {
  const forme = formatDuFichier(f)
  const video = estVideo(f)
  const duree = 'duree' in f && f.duree ? direDuree(f.duree) : ''
  const poids = 'taille' in f && f.taille ? direPoids(f.taille) : ''
  return [f.nom, forme ? (video ? FORMES_VIDEO[forme] : FORMES_IMAGE[forme]) : '', duree, separateur === ' · ' ? poids : ''].filter(Boolean).join(separateur)
}

// Ce qui cloche entre une vidéo et le fichier déposé pour elle (audit du 31/12/2026), dit dès le dépôt, sur la vidéo, dans
// sa fenêtre et au monteur : une forme qui n'est pas celle prévue, ou moins de 3 s (Meta la refuse).
export function ecartsFichier(format: string, f: Pick<FichierVideo, 'largeur' | 'hauteur' | 'duree'>): string[] {
  const ecarts: string[] = []
  const forme = formatDuFichier(f)
  const prevue = formeDuFormat(format)
  if (forme && prevue && forme !== prevue) ecarts.push(`Fichier en ${FORMES_VIDEO[forme]}, vidéo prévue en ${FORMES_VIDEO[prevue]}`)
  if (f.duree !== null && f.duree < 3) ecarts.push(`${direDuree(f.duree)} : Meta refuse moins de 3 s`)
  return ecarts
}

// Les fichiers qu'une publication enverrait : la vidéo finale, ou les fichiers du visuel livré.
export function fichiersDuContenu(c: ContenuEnvoi | undefined): (FichierDrive | FichierVideo)[] {
  if (!c) return []
  if (c.genre === 'video') return c.fichier ? [c.fichier] : []
  return c.livre ? c.fichiers : []
}

// Pourquoi Meta refuserait ce format avec ces fichiers ; rien si tout va.
export function refusFormat(format: string, plateformes: Plateforme[], fichiers: (FichierDrive | FichierVideo)[]): string | null {
  const ig = plateformes.includes('instagram')
  const fb = plateformes.includes('facebook')
  const un = fichiers[0]
  if (!un) return null
  const duree = 'duree' in un ? un.duree : null
  const taille = 'taille' in un ? un.taille : null
  const forme = un.largeur && un.hauteur ? un.largeur / un.hauteur : null
  const video = (max: number, poids: number) => {
    if (!/^video\/(mp4|quicktime)$/.test(un.type)) return 'La vidéo doit être en MP4 ou en MOV'
    if (duree !== null && duree < 3) return 'La vidéo fait moins de 3 s : Meta la refuse'
    if (duree !== null && duree > max) return `${direDuree(max)} au plus, la vidéo fait ${direDuree(duree)}`
    if (taille !== null && taille > poids * MO) return `${poids} Mo au plus, la vidéo fait ${direPoids(taille)}`
    return null
  }
  // Facebook, en Reel et en Story : 540 pixels au moins sur le petit côté (« Resolution too low »).
  const petit = un.largeur && un.hauteur ? Math.min(un.largeur, un.hauteur) : null
  const tropPetite = () => (fb && petit !== null && petit < 540 ? `Facebook : 540 pixels de large au moins, la vidéo en fait ${petit}` : null)
  if (format === 'Reel') {
    if (fichiers.length > 1 || !estVideo(un)) return 'Un Reel prend une vidéo'
    // Instagram : de 3 s à 15 min, 300 Mo. Facebook : de 3 à 90 s.
    if (fb && duree !== null && duree > 90) return `Reel Facebook : 90 s au plus, la vidéo fait ${direDuree(duree)}`
    return video(900, 300) ?? tropPetite()
  }
  if (format === 'Vidéo') {
    if (fichiers.length > 1 || !estVideo(un)) return 'Ce format prend une vidéo'
    return video(ig ? 900 : 14400, 300)
  }
  if (format === 'Story') {
    if (fichiers.length > 1) return 'Une story prend un seul fichier'
    if (estVideo(un)) return video(60, ig ? 100 : 300) ?? tropPetite()
    return estImage(un) ? null : 'Une story prend une image ou une vidéo'
  }
  if (format === 'Post') {
    if (estVideo(un)) return 'Un Post prend un visuel : pour une vidéo, choisis Reel'
    if (!estImage(un)) return 'Un Post prend une image'
    if (fichiers.length > 1) return 'Ce visuel a plusieurs fichiers : choisis Carrousel'
    if (ig && forme !== null && (forme < 0.79 || forme > 1.92)) return 'Instagram refuse cette forme en Post : entre 4:5 et 1,91:1'
    return null
  }
  if (format === 'Carrousel') {
    if (fichiers.length < 2 || fichiers.length > 10 || !fichiers.every(estImage)) return 'Un carrousel prend de 2 à 10 images'
    return null
  }
  return 'Choisis le format'
}

// La page d'où part la publication : la seule du client, ou celle choisie quand il en a plusieurs.
export const pageDeLEnvoi = (pages: PageEnvoi[], choisie: string) => (pages.length === 1 ? pages[0] : (pages.find((p) => p.id === choisie) ?? null))

// Le texte publié : la légende, puis les hashtags (comme le community manager le copie).
export const texteEnvoi = (p: Pick<Publication, 'legende' | 'hashtags'>) => [p.legende.trim(), p.hashtags.trim()].filter(Boolean).join('\n\n')

// Tout ce que Rubis vérifie pour une publication qui part toute seule. « pret » : où elle part et avec quel fichier.
export function verifierEnvoi(ctx: ContexteEnvoi, s: SaisieEnvoi): { verifs: Verif[]; manque: Verif[]; pret: string; page: PageEnvoi | null } {
  const verifs: Verif[] = []
  const meta = s.plateformes.filter((p) => p !== 'tiktok')
  const ig = meta.includes('instagram')
  if (s.plateformes.includes('tiktok')) verifs.push({ cle: 'tiktok', ok: false, quoi: 'TikTok', detail: 'Ne part pas tout seul : mets-le dans une publication à la main' })
  else if (!meta.length) verifs.push({ cle: 'ou', ok: false, quoi: 'Où', detail: 'Coche Instagram ou Facebook' })

  // La connexion à Meta, et ce qui est accordé pour publier là où elle part.
  const { connecte, fin } = ctx.meta
  const accorde = meta.every((p) => ctx.meta[p as 'facebook' | 'instagram'])
  const reconnecter = { label: 'Reconnecter', href: '/api/meta/connexion', dehors: true }
  const ouvrir = { label: 'Ouvrir Meta', href: META }
  if (!connecte) verifs.push({ cle: 'meta', ok: false, quoi: 'Connexion Meta', detail: 'Meta n’est pas connecté', action: ouvrir })
  else if (fin && fin < ctx.jour) verifs.push({ cle: 'meta', ok: false, quoi: 'Connexion Meta', detail: 'Connexion fermée par Meta', action: reconnecter })
  else if (!accorde) verifs.push({ cle: 'meta', ok: false, quoi: 'Connexion Meta', detail: '« Publier » n’est pas accordé', action: ouvrir })
  else if (fin && s.date && fin < s.date) verifs.push({ cle: 'meta', ok: false, quoi: 'Connexion Meta', detail: `Se termine le ${dateFr(fin)}, avant l’envoi`, action: reconnecter })
  else verifs.push({ cle: 'meta', ok: true, quoi: 'Connexion Meta', detail: `« Publier » accordé${fin ? `, valable jusqu’au ${dateFr(fin)}` : ''}` })

  // La page Facebook du client, et son compte Instagram.
  const page = pageDeLEnvoi(ctx.pages, s.page_meta)
  if (!ctx.pages.length) verifs.push({ cle: 'page', ok: false, quoi: 'Page Facebook', detail: 'Aucune page rattachée à ce client', action: ouvrir })
  else if (!page) verifs.push({ cle: 'page', ok: false, quoi: 'Page Facebook', detail: 'Choisis la page' })
  else verifs.push({ cle: 'page', ok: true, quoi: 'Page Facebook', detail: page.nom || page.id })
  const compte = page?.instagram ? (/^\d+$/.test(page.instagram) ? 'Instagram relié' : `@${page.instagram}`) : ''
  if (ig && page) verifs.push(compte ? { cle: 'instagram', ok: true, quoi: 'Instagram', detail: compte } : { cle: 'instagram', ok: false, quoi: 'Instagram', detail: 'Pas relié à la page Facebook' })

  // Le fichier, puis le format.
  const c = ctx.contenus[s.contenu]
  const fichiers = fichiersDuContenu(c)
  if (!c) verifs.push({ cle: 'fichier', ok: false, quoi: 'Fichier', detail: 'Choisis une vidéo ou un visuel du projet' })
  else if (c.genre === 'video' && !c.fichier) verifs.push({ cle: 'fichier', ok: false, quoi: 'Fichier', detail: 'Il manque la vidéo finale', action: { label: 'Déposer la vidéo', href: c.lien } })
  else if (c.genre === 'visuel' && !fichiers.length)
    verifs.push({ cle: 'fichier', ok: false, quoi: 'Fichier', detail: c.fichiers.length ? 'Le visuel n’est pas encore validé' : 'Il manque le fichier du visuel', action: { label: 'Ouvrir le visuel', href: c.lien } })
  else verifs.push({ cle: 'fichier', ok: true, quoi: 'Fichier', detail: fichiers.length > 1 ? `${fichiers.length} fichiers` : direFichier(fichiers[0]) })
  if (fichiers.length) {
    const refus = refusFormat(s.format, meta, fichiers)
    // Aucun format ne prendrait ce fichier : c'est lui qu'il faut changer, et le lien y mène.
    const changer = refus && c?.lien && FORMATS_PUBLICATION.every((f) => refusFormat(f, meta, fichiers)) ? { action: { label: c.genre === 'video' ? 'Remplacer la vidéo' : 'Ouvrir le visuel', href: c.lien } } : {}
    verifs.push(refus ? { cle: 'format', ok: false, quoi: 'Format', detail: refus, ...changer } : { cle: 'format', ok: true, quoi: 'Format', detail: `${s.format} : accepté` })
  }
  // Ce que l'API de Meta ne sait pas poser : le lien d'une story.
  if (s.format === 'Story' && s.lien.trim()) verifs.push({ cle: 'lien', ok: false, quoi: 'Story avec lien', detail: 'Le lien ne se pose qu’à la main' })
  if (ig) {
    const texte = texteEnvoi(s)
    if (texte.length > 2200) verifs.push({ cle: 'legende', ok: false, quoi: 'Légende', detail: `Instagram : 2 200 caractères au plus, il y en a ${texte.length}` })
    else if ((texte.match(/#[^\s#]+/g) ?? []).length > 30) verifs.push({ cle: 'legende', ok: false, quoi: 'Légende', detail: 'Instagram : 30 hashtags au plus' })
  }
  if (!s.date || !s.heure) verifs.push({ cle: 'quand', ok: false, quoi: 'Date et heure', detail: 'Donne la date et l’heure de l’envoi' })

  const manque = verifs.filter((v) => !v.ok)
  const pret = [page ? page.nom || page.id : '', ig ? compte : '', fichiers.length > 1 ? `${fichiers.length} fichiers` : fichiers[0] ? direFichier(fichiers[0], ', ') : ''].filter(Boolean).join(' · ')
  return { verifs, manque, pret, page }
}

// Pourquoi une publication reste à la main, quand ce n'est pas un choix : « TikTok », « Story avec lien ».
export function raisonALaMain(p: Pick<Publication, 'plateformes' | 'format' | 'lien'>) {
  if (p.plateformes.length && p.plateformes.every((x) => x === 'tiktok')) return 'TikTok'
  if (p.format === 'Story' && p.lien.trim()) return 'Story avec lien'
  return ''
}

// Une publication que Rubis envoie : organique, et laissée en automatique.
export const partSeule = (p: Pick<Publication, 'diffusion' | 'envoi'>) => p.diffusion === 'organique' && p.envoi === 'auto'
export const estEnvoi = (v: unknown): v is EnvoiPublication => v === 'auto' || v === 'main'

// L'instant prévu : la date et l'heure sont celles de l'Algérie (UTC+1 toute l'année).
export function instantPrevu(date: string | null, heure: string): Date | null {
  if (!date || !/^\d{2}:\d{2}$/.test(heure)) return null
  const d = new Date(`${date}T${heure}:00+01:00`)
  return Number.isNaN(d.getTime()) ? null : d
}

// ---------- Où en est un envoi ----------

// Une ligne de « publication_envois », telle que la liste et la fenêtre la lisent.
export type EnvoiVu = { publication: string; plateforme: 'instagram' | 'facebook'; prevu_le: string; etat: 'encours' | 'ok' | 'echec' | 'annule'; etape: string; debut: string; fin: string | null; lien: string; erreur: string }
// Ce que Rubis a fait d'une publication : publiée par lui (quand), en cours d'envoi, ou en échec (où, pourquoi, quand ;
// « parties » : les plateformes où elle est quand même partie).
type Reseau = 'instagram' | 'facebook'
export type EchecEnvoi = { genre: 'echec'; le: string; raisons: { plateforme: Reseau; raison: string }[]; parties: Reseau[] }
export type EtatEnvoi = { genre: 'publiee'; le: string } | { genre: 'encours' } | EchecEnvoi

export function etatEnvoi(p: Pick<Publication, 'id' | 'diffusion' | 'envoi' | 'statut' | 'date' | 'heure'>, lignes: EnvoiVu[]): EtatEnvoi | null {
  const siennes = lignes.filter((l) => l.publication === p.id)
  if (!siennes.length) return null
  if (p.statut === 'publiee') {
    const le = siennes.filter((l) => l.etat === 'ok' && l.fin).map((l) => l.fin as string).sort().pop()
    return le ? { genre: 'publiee', le } : null
  }
  const prevu = partSeule(p) && p.statut === 'programmee' ? instantPrevu(p.date, p.heure)?.getTime() : undefined
  if (!prevu) return null
  // La dernière ligne de chaque plateforme, pour l'heure prévue aujourd'hui (une publication déplacée repart de zéro).
  const dernieres = new Map<string, EnvoiVu>()
  for (const l of [...siennes].sort((a, b) => a.debut.localeCompare(b.debut))) if (new Date(l.prevu_le).getTime() === prevu && l.etat !== 'annule') dernieres.set(l.plateforme, l)
  const echecs = [...dernieres.values()].filter((l) => l.etat === 'echec')
  if (echecs.length)
    return {
      genre: 'echec',
      le: echecs.map((l) => l.fin ?? l.debut).sort().pop() as string,
      raisons: echecs.map((l) => ({ plateforme: l.plateforme, raison: l.erreur || 'Erreur inconnue' })),
      parties: [...dernieres.values()].filter((l) => l.etat === 'ok').map((l) => l.plateforme),
    }
  return [...dernieres.values()].some((l) => l.etat === 'encours') && prevu <= Date.now() + 60_000 ? { genre: 'encours' } : null
}

// Un échec en une phrase : la raison seule si rien n'est parti et qu'elle est la même partout ; sinon plateforme par
// plateforme, en commençant par celles où la publication est partie (« Instagram : partie ; Facebook : … »).
export function direEchec(e: Pick<EchecEnvoi, 'raisons' | 'parties'>, nom: (p: Reseau) => string) {
  const uniques = [...new Set(e.raisons.map((r) => r.raison))]
  if (uniques.length === 1 && !e.parties.length) return uniques[0]
  return [...e.parties.map((p) => `${nom(p)} : partie`), ...e.raisons.map((r) => `${nom(r.plateforme)} : ${r.raison}`)].join(' ; ')
}
