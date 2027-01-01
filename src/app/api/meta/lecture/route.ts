import { after, connection } from 'next/server'
import { verifierTousLesAcces } from '@/lib/donnees-acces'
import { metaPret } from '@/lib/meta-cle'
import { lireToutMeta } from '@/lib/meta-lecture'
import { envoyerPublications } from '@/lib/moteur-publications'
import { verifierNigrou } from '@/lib/nigrou-regles'
import { adminClient, adminPret } from '@/lib/supabase/admin'
import { basePrete } from '@/lib/supabase/config'
import { tiktokPret } from '@/lib/tiktok-cle'
import { lireToutTiktok } from '@/lib/tiktok-lecture'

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
  // TikTok (étape 1 validée le 21/12/2026) : la même tâche planifiée lance aussi sa lecture, avec les mêmes précautions.
  const tiktok: string[] = []
  if (tiktokPret()) {
    const { data: liees } = await admin.from('tiktok_connexions').select('user_id')
    for (const c of (liees ?? []) as { user_id: string }[]) {
      const { data: recente } = await admin.from('tiktok_lectures').select('id').eq('user_id', c.user_id).eq('etat', 'ok').gte('debut', depuis).limit(1)
      if (!recente?.length) tiktok.push(c.user_id)
    }
  }
  // La réponse part tout de suite ; la lecture continue ensuite, jusqu'à quatre minutes pour Meta, puis deux pour TikTok.
  const lire = async () => {
    for (const moi of aLire) {
      await lireToutMeta(moi, 4 * 60_000).catch(() => null)
      // Après la lecture : les règles de Nigrou, et son point du matin par e-mail.
      await verifierNigrou(moi).catch(() => null)
    }
    for (const moi of tiktok) await lireToutTiktok(moi, 2 * 60_000).catch(() => null)
  }
  // L'envoi automatique des publications (maquette validée le 31/12/2026) : à chaque passage de la tâche planifiée, en même
  // temps que la lecture et sans l'attendre, ce qui doit partir dans les minutes qui viennent est préparé, puis publié à
  // l'heure. Les accès que les clients donnent par leur lien se vérifient aussi, toutes les dix minutes (01/01/2027).
  after(() => Promise.all([lire(), envoyerPublications().catch(() => undefined), verifierTousLesAcces().catch(() => undefined)]))
  return Response.json({ ok: true }, { headers: sans })
}
