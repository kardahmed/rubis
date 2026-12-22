import { connection, type NextRequest } from 'next/server'
import { pagePartagee } from '@/lib/depot-designer'
import { driveDisponible } from '@/lib/donnees-drive'
import { vignetteDrive } from '@/lib/google-api'

// La vignette d'un fichier déposé, pour la page du designer (sans compte) : seulement un fichier noté sur un visuel de la
// page de ce lien.
export async function GET(request: NextRequest, { params }: { params: Promise<{ jeton: string }> }) {
  await connection()
  const { jeton } = await params
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!/^[A-Za-z0-9_-]{10,120}$/.test(id)) return new Response(null, { status: 400 })
  const lu = await pagePartagee(jeton)
  if (!lu || !lu.page.visuels.some((v) => v.fichiers.some((f) => f.id === id)) || !(await driveDisponible(lu.page.user_id))) return new Response(null, { status: 404 })
  const r = await vignetteDrive(lu.page.user_id, id).catch(() => null)
  if (!r?.body) return new Response(null, { status: 404 })
  return new Response(r.body, { headers: { 'Content-Type': r.headers.get('content-type') ?? 'image/jpeg', 'Cache-Control': 'private, max-age=600' } })
}
