import { after, connection } from 'next/server'
import { metaPret } from '@/lib/meta-cle'
import { lireToutMeta } from '@/lib/meta-lecture'
import { verifierNigrou } from '@/lib/nigrou-regles'
import { adminClient, adminPret } from '@/lib/supabase/admin'
import { basePrete } from '@/lib/supabase/config'

// La lecture qui part toute seule : cette adresse est appelée par une tâche planifiée, sans personne de connecté.
// Elle ne rend rien d'autre que « ok » et ne fait que lancer la lecture des comptes cochés : chaque chose n'est relue
// que si elle a l'âge de l'être, une seule lecture tourne à la fois, et deux départs sont espacés d'au moins cinq minutes.
export async function GET() {
  await connection()
  const sans = { 'Cache-Control': 'no-store' }
  if (!basePrete() || !metaPret() || !adminPret()) return Response.json({ ok: false }, { status: 503, headers: sans })
  const admin = adminClient()
  const { data: connexions } = await admin.from('meta_connexions').select('user_id')
  const depuis = new Date(Date.now() - 5 * 60_000).toISOString()
  const aLire: string[] = []
  for (const c of (connexions ?? []) as { user_id: string }[]) {
    // Seule une étape réussie compte : un échec tout récent (une connexion ratée, une liste refusée) ne retarde pas la lecture suivante.
    const { data: recente } = await admin.from('meta_lectures').select('id').eq('user_id', c.user_id).eq('etat', 'ok').gte('debut', depuis).limit(1)
    if (!recente?.length) aLire.push(c.user_id)
  }
  // La réponse part tout de suite ; la lecture continue ensuite, jusqu'à quatre minutes.
  after(async () => {
    for (const moi of aLire) {
      await lireToutMeta(moi, 4 * 60_000).catch(() => null)
      // Après la lecture : les règles de Nigrou, et son point du matin par e-mail.
      await verifierNigrou(moi).catch(() => null)
    }
  })
  return Response.json({ ok: true }, { headers: sans })
}
