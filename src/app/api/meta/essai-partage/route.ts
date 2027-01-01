import { connection, type NextRequest } from 'next/server'
import { jetonMeta } from '@/lib/donnees-meta'
import { ErreurMeta, appelerMeta } from '@/lib/meta-api'
import { metaPret } from '@/lib/meta-cle'
import { utilisateur } from '@/lib/supabase/server'

// Essai demandé le 01/01/2027, à retirer ensuite : Meta laisse-t-il Rubis partager un compte pub avec un Business Manager,
// au nom de son propriétaire ? Le compte et le Business Manager sont fixes : les miens, et rien d'autre.
const COMPTE = 'act_1740124403033478'
const BM = '733591771971181'

export async function POST(request: NextRequest) {
  await connection()
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return new Response(null, { status: 403 })
  const { id: moi } = await utilisateur()
  const jeton = moi && metaPret() ? await jetonMeta(moi).catch(() => null) : null
  if (!jeton) return new Response(null, { status: 403 })
  const dire = (e: unknown) => ({ erreur: e instanceof ErreurMeta ? `${e.code}/${e.sous} ${e.message}` : 'Meta ne répond pas' })
  const voir = () => appelerMeta(`${COMPTE}/agencies`, { fields: 'id,name,permitted_tasks,access_status' }, { jeton }).catch(dire)
  const avant = await voir()
  const partage = await appelerMeta(`${COMPTE}/agencies`, { business: BM, permitted_tasks: JSON.stringify(['ADVERTISE', 'ANALYZE']) }, { jeton, methode: 'POST', corps: true }).catch(dire)
  return Response.json({ avant, partage, apres: await voir() }, { headers: { 'Cache-Control': 'no-store' } })
}
