import { connection, type NextRequest } from 'next/server'
import { driveDisponible } from '@/lib/donnees-drive'
import { vignetteDrive } from '@/lib/google-api'
import { fichiersDuLien } from '@/lib/partage-publications'

// La vignette d'un fichier déposé, pour un lien sans compte (designer ou community manager) : seulement un fichier que ce
// lien montre.
export async function GET(request: NextRequest, { params }: { params: Promise<{ jeton: string }> }) {
  await connection()
  const { jeton } = await params
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!/^[A-Za-z0-9_-]{10,120}$/.test(id)) return new Response(null, { status: 400 })
  const lien = await fichiersDuLien(jeton)
  if (!lien || !lien.ids.has(id) || !(await driveDisponible(lien.proprio))) return new Response(null, { status: 404 })
  const r = await vignetteDrive(lien.proprio, id).catch(() => null)
  if (!r?.body) return new Response(null, { status: 404 })
  return new Response(r.body, { headers: { 'Content-Type': r.headers.get('content-type') ?? 'image/jpeg', 'Cache-Control': 'private, max-age=600' } })
}
