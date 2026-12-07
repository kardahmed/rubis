import { connection, type NextRequest } from 'next/server'
import { accesDrive, dansLaRacine, driveDisponible } from '@/lib/donnees-drive'
import { vignetteDrive } from '@/lib/google-api'

// La vignette d'un fichier privé du Drive, servie par Rubis après vérification : moi, ou le client dont c'est le dossier.
export async function GET(request: NextRequest) {
  await connection()
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!/^[A-Za-z0-9_-]{10,}$/.test(id)) return new Response(null, { status: 400 })
  const a = await accesDrive().catch(() => null)
  if (!a || !(await driveDisponible(a.proprio)) || !(await dansLaRacine(a, id))) return new Response(null, { status: 404 })
  const r = await vignetteDrive(a.proprio, id).catch(() => null)
  if (!r?.body) return new Response(null, { status: 404 })
  return new Response(r.body, { headers: { 'Content-Type': r.headers.get('content-type') ?? 'image/jpeg', 'Cache-Control': 'private, max-age=600' } })
}
