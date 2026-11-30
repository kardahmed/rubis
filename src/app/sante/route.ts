import { connection } from 'next/server'
import { SUPABASE_KEY, SUPABASE_URL, basePrete } from '@/lib/supabase/config'

// Veille : une lecture minuscule dans la base (aucune donnée), et son temps d'aller-retour.
// Appelée toutes les 3 heures par une tâche planifiée Hostinger : le serveur reste éveillé et la base active.
export async function GET() {
  await connection()
  if (!basePrete()) return Response.json({ ok: false }, { status: 503 })
  const mesures: number[] = []
  let ok = true
  for (let i = 0; i < 2; i++) {
    const debut = performance.now()
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/sante`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
      body: '{}',
      cache: 'no-store',
    }).catch(() => null)
    ok = ok && !!r?.ok
    mesures.push(Math.round(performance.now() - debut))
  }
  return Response.json({ ok, base_ms: mesures }, { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } })
}
