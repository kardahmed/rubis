import { connection, type NextRequest } from 'next/server'
import sharp from 'sharp'
import { driveDisponible } from '@/lib/donnees-drive'
import { contenuDrive, infosDrive } from '@/lib/google-api'
import { lireJetonMedia, type JetonMedia } from '@/lib/media-publications'

// Le fichier d'une publication, lu par Meta au moment de l'envoi (maquette validée le 31/12/2026). Sans compte : l'adresse
// signée fait foi (un seul fichier, pour trois heures). Une image part en JPEG (Instagram n'accepte que lui), à la bonne
// largeur ; une vidéo part telle quelle, par morceaux si Meta le demande.

const IMAGE_MAX = 40 * 1024 * 1024
const rien = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })

async function fichierDe(jeton: string): Promise<{ lu: JetonMedia; type: string; taille: string | undefined } | null> {
  const lu = lireJetonMedia(jeton)
  if (!lu || !(await driveDisponible(lu.proprio))) return null
  const f = await infosDrive(lu.proprio, lu.fichier).catch(() => null)
  if (!f || f.trashed) return null
  const attendu = lu.mode === 'jpeg' ? f.mimeType.startsWith('image/') : f.mimeType.startsWith('video/')
  return attendu ? { lu, type: f.mimeType, taille: f.size } : null
}

// L'image en JPEG : remise à l'endroit, sur fond blanc si elle a de la transparence, jamais agrandie.
async function enJpeg(lu: JetonMedia): Promise<Buffer | null> {
  const r = await contenuDrive(lu.proprio, lu.fichier, undefined, 60000).catch(() => null)
  if (!r?.ok) return null
  const octets = Buffer.from(await r.arrayBuffer())
  if (!octets.length || octets.length > IMAGE_MAX) return null
  return sharp(octets).rotate().flatten({ background: '#ffffff' }).resize({ width: lu.largeur, withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer()
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ jeton: string }> }) {
  await connection()
  const { jeton } = await params
  const f = await fichierDe(jeton)
  if (!f) return rien()
  if (f.lu.mode === 'jpeg') {
    const image = await enJpeg(f.lu).catch(() => null)
    if (!image) return rien()
    return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(image.length), 'Cache-Control': 'private, no-store' } })
  }
  const plage = request.headers.get('range') ?? undefined
  const r = await contenuDrive(f.lu.proprio, f.lu.fichier, plage, 30 * 60 * 1000).catch(() => null)
  if (!r || !r.body || (r.status !== 200 && r.status !== 206)) return rien()
  const entetes = new Headers({ 'Content-Type': f.type, 'Cache-Control': 'private, no-store', 'Accept-Ranges': 'bytes' })
  for (const n of ['content-length', 'content-range']) {
    const v = r.headers.get(n)
    if (v) entetes.set(n, v)
  }
  return new Response(r.body, { status: r.status, headers: entetes })
}

// Avant de télécharger, Meta demande parfois seulement le type et le poids.
export async function HEAD(_: NextRequest, { params }: { params: Promise<{ jeton: string }> }) {
  await connection()
  const { jeton } = await params
  const f = await fichierDe(jeton)
  if (!f) return rien()
  if (f.lu.mode === 'jpeg') return new Response(null, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store' } })
  return new Response(null, { headers: { 'Content-Type': f.type, ...(f.taille ? { 'Content-Length': f.taille } : {}), 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-store' } })
}
