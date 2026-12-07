import { connection, type NextRequest } from 'next/server'
import { accesDrive, dansLaRacine, driveDisponible } from '@/lib/donnees-drive'
import { contenuDrive } from '@/lib/google-api'

// Une vidéo privée du Drive, lue par morceaux (le lecteur du navigateur demande des plages), après vérification de l'accès.
export async function GET(request: NextRequest) {
  await connection()
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!/^[A-Za-z0-9_-]{10,}$/.test(id)) return new Response(null, { status: 400 })
  const a = await accesDrive().catch(() => null)
  if (!a || !(await driveDisponible(a.proprio)) || !(await dansLaRacine(a, id))) return new Response(null, { status: 404 })
  const plage = request.headers.get('range') ?? undefined
  const r = await contenuDrive(a.proprio, id, plage, 300000).catch(() => null)
  if (!r || !r.body || (r.status !== 200 && r.status !== 206)) return new Response(null, { status: 404 })
  const entetes = new Headers({ 'Cache-Control': 'private, no-store', 'Accept-Ranges': 'bytes' })
  for (const n of ['content-type', 'content-length', 'content-range']) {
    const v = r.headers.get(n)
    if (v) entetes.set(n, v)
  }
  return new Response(r.body, { status: r.status, headers: entetes })
}
