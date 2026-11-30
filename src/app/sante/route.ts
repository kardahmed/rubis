import { connection } from 'next/server'
import { SUPABASE_KEY, SUPABASE_URL, basePrete } from '@/lib/supabase/config'

// État du serveur : temps d'un aller-retour vers la base (sans aucune donnée). Utile pour surveiller la vitesse.
export async function GET() {
  await connection()
  if (!basePrete()) return Response.json({ ok: false }, { status: 503 })
  const mesures: number[] = []
  for (let i = 0; i < 3; i++) {
    const debut = performance.now()
    await fetch(`${SUPABASE_URL}/auth/v1/health`, { headers: { apikey: SUPABASE_KEY }, cache: 'no-store' }).catch(() => null)
    mesures.push(Math.round(performance.now() - debut))
  }
  return Response.json({ ok: true, base_ms: mesures }, { headers: { 'Cache-Control': 'no-store' } })
}
