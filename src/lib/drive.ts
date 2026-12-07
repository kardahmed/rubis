// Les créatifs d'un ad, lus dans Drive : le lien d'un fichier, ou d'un dossier qui contient le visuel.
// Rubis lit seulement ce qui est partagé avec « Tout le monde avec le lien » : il n'a aucun accès au Drive lui-même.

export type FichierDrive = { id: string; nom: string; genre: 'image' | 'video' }
export type LectureDrive = { fichiers: FichierDrive[]; probleme: string | null }

const IMAGES = /\.(jpe?g|png|webp|gif|bmp|tiff?)$/i
const VIDEOS = /\.(mp4|mov|m4v|avi|mkv|webm|3gp|mpe?g|wmv)$/i
const ID = '[A-Za-z0-9_-]{10,}'

const genreDe = (nom: string, type = ''): FichierDrive['genre'] | null =>
  IMAGES.test(nom) || type.startsWith('image/') ? 'image' : VIDEOS.test(nom) || type.startsWith('video/') ? 'video' : null

// Le fichier ou le dossier que désigne un lien de Drive.
export function lienDrive(url: string): { dossier?: string; fichier?: string } | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (!['drive.google.com', 'docs.google.com'].includes(u.hostname)) return null
  const dossier = u.pathname.match(new RegExp(`/folders/(${ID})`))?.[1]
  if (dossier) return { dossier }
  const fichier = u.pathname.match(new RegExp(`/(?:file/)?d/(${ID})`))?.[1] ?? u.searchParams.get('id')
  return fichier && new RegExp(`^${ID}$`).test(fichier) ? { fichier } : null
}

// L'adresse qui rend le fichier lui-même (pas la page de Drive). Meta peut aussi la lire pour une vidéo.
export const adresseFichier = (id: string) => `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`

const decoder = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim()

async function lireAdresse(url: string, attente = 20000) {
  return fetch(url, { cache: 'no-store', redirect: 'follow', signal: AbortSignal.timeout(attente) })
}

// Les images et vidéos d'un lien de Drive. Un dossier : les fichiers qu'il contient (pas ses sous-dossiers).
export async function lireDrive(url: string): Promise<LectureDrive> {
  const lien = lienDrive(url)
  if (!lien) return { fichiers: [], probleme: 'Le lien du créatif n’est pas un lien de Drive.' }
  try {
    if (lien.dossier) {
      const r = await lireAdresse(`https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(lien.dossier)}`)
      if (!r.ok) return { fichiers: [], probleme: 'Le dossier Drive ne s’ouvre pas : partage-le avec « Tout le monde avec le lien ».' }
      const html = await r.text()
      const fichiers: FichierDrive[] = []
      for (const m of html.matchAll(new RegExp(`id="entry-(${ID})"[\\s\\S]*?<a href="([^"]*)"[\\s\\S]*?class="flip-entry-title">([^<]*)<`, 'g'))) {
        if (m[2].includes('/folders/')) continue
        const nom = decoder(m[3])
        const genre = genreDe(nom)
        if (genre && !fichiers.some((f) => f.id === m[1])) fichiers.push({ id: m[1], nom, genre })
      }
      if (fichiers.length === 0) return { fichiers, probleme: 'Le dossier Drive ne contient aucune image ni vidéo, ou il n’est pas partagé avec « Tout le monde avec le lien ».' }
      return { fichiers, probleme: null }
    }
    // Un fichier : son nom et son type se lisent dans les en-têtes, sans le télécharger en entier.
    const id = lien.fichier!
    const r = await lireAdresse(adresseFichier(id))
    const type = r.headers.get('content-type') ?? ''
    const nom = decoder(decodeURIComponent((r.headers.get('content-disposition') ?? '').match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i)?.[1] ?? ''))
    await r.body?.cancel()
    if (!r.ok || type.startsWith('text/html')) return { fichiers: [], probleme: 'Le fichier Drive ne s’ouvre pas : partage-le avec « Tout le monde avec le lien ».' }
    const genre = genreDe(nom, type)
    if (!genre) return { fichiers: [], probleme: 'Le fichier Drive n’est ni une image ni une vidéo.' }
    return { fichiers: [{ id, nom: nom || 'créatif', genre }], probleme: null }
  } catch {
    return { fichiers: [], probleme: 'Drive ne répond pas. Réessaie.' }
  }
}

// Ce qu'un ad peut envoyer à Meta : une image, ou une vidéo (avec son image d'aperçu si le dossier en a une).
export function visuelDe(fichiers: FichierDrive[]): { visuel: FichierDrive; apercu: FichierDrive | null } | string {
  const videos = fichiers.filter((f) => f.genre === 'video')
  const images = fichiers.filter((f) => f.genre === 'image')
  if (videos.length === 1 && images.length <= 1) return { visuel: videos[0], apercu: images[0] ?? null }
  if (videos.length === 0 && images.length === 1) return { visuel: images[0], apercu: null }
  return `Le créatif contient ${videos.length ? `${videos.length} vidéo${videos.length > 1 ? 's' : ''}` : ''}${videos.length && images.length ? ' et ' : ''}${images.length ? `${images.length} image${images.length > 1 ? 's' : ''}` : ''} : une pub prend une image, ou une vidéo avec au plus une image d’aperçu. Mets un dossier par pub.`
}

// Une image, téléchargée pour être envoyée à Meta (30 Mo au plus).
export async function telechargerImage(id: string): Promise<Buffer> {
  const r = await lireAdresse(adresseFichier(id), 60000)
  const type = r.headers.get('content-type') ?? ''
  if (!r.ok || type.startsWith('text/html')) throw new Error('L’image ne s’ouvre pas dans Drive : partage-la avec « Tout le monde avec le lien ».')
  const taille = Number(r.headers.get('content-length') ?? 0)
  if (taille > 30 * 1024 * 1024) throw new Error('L’image dépasse 30 Mo : Meta la refuse.')
  const octets = Buffer.from(await r.arrayBuffer())
  if (octets.length > 30 * 1024 * 1024) throw new Error('L’image dépasse 30 Mo : Meta la refuse.')
  return octets
}
