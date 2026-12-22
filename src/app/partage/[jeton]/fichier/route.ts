import { connection, type NextRequest } from 'next/server'
import { driveDisponible } from '@/lib/donnees-drive'
import { contenuDrive, infosDrive } from '@/lib/google-api'
import { fichiersDuLien } from '@/lib/partage-publications'

// Télécharger un fichier pour le community manager (maquette validée le 22/12/2026) : seulement un fichier que ce lien
// montre, envoyé tel quel depuis le Drive.
export async function GET(request: NextRequest, { params }: { params: Promise<{ jeton: string }> }) {
  await connection()
  const { jeton } = await params
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!/^[A-Za-z0-9_-]{10,120}$/.test(id)) return new Response(null, { status: 400 })
  const lien = await fichiersDuLien(jeton)
  if (!lien || !lien.ids.has(id) || !(await driveDisponible(lien.proprio))) return new Response(null, { status: 404 })
  const f = await infosDrive(lien.proprio, id).catch(() => null)
  if (!f || f.trashed) return new Response(null, { status: 404 })
  const r = await contenuDrive(lien.proprio, id, undefined, 30 * 60 * 1000).catch(() => null)
  if (!r?.ok || !r.body) return new Response(null, { status: 404 })
  const nom = f.name.replace(/[\r\n"]/g, '') || 'fichier'
  return new Response(r.body, {
    headers: {
      'Content-Type': f.mimeType || 'application/octet-stream',
      ...(f.size ? { 'Content-Length': f.size } : {}),
      'Content-Disposition': `attachment; filename="${nom.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(nom)}`,
      'Cache-Control': 'private, no-store',
    },
  })
}
