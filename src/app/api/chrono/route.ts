import { connection } from 'next/server'
import { listerComptesPub, lireBudget, lireClient, listerCampagnes, lirePlanDuBudget, lireProfil, compterAValider } from '@/lib/donnees'
import { lireLlc } from '@/lib/donnees-llc'
import { listerComptesMetaRelies } from '@/lib/donnees-meta'
import { lireContexteEnvoi } from '@/lib/donnees-envoi'
import { jetonMeta } from '@/lib/donnees-meta'
import { minimumJourMeta } from '@/lib/meta-api'
import { preparerEnvoi } from '@/lib/meta-envoi'
import { utilisateur } from '@/lib/supabase/server'

// Temporaire : mesure de ce qui ralentit les pages (réservé au propriétaire).
export async function GET() {
  await connection()
  const t: Record<string, number> = {}
  const m = async <T,>(n: string, f: () => Promise<T>) => {
    const d = performance.now()
    const r = await f()
    t[n] = Math.round(performance.now() - d)
    return r
  }
  const { id: moi } = await m('claims', () => utilisateur())
  if (!moi) return new Response('non', { status: 401 })
  await m('client', () => lireClient('9787b182-cc24-4ff8-8ef0-aced64243198'))
  await m('budget', () => lireBudget('1a70f56c-e215-4c0d-b982-8d34fe39fa3d'))
  await m('campagnes', () => listerCampagnes('1a70f56c-e215-4c0d-b982-8d34fe39fa3d'))
  await m('comptesPub', () => listerComptesPub())
  await m('plan', () => lirePlanDuBudget('1a70f56c-e215-4c0d-b982-8d34fe39fa3d'))
  await m('comptesMeta', () => listerComptesMetaRelies())
  await m('profil', () => lireProfil())
  await m('llc', () => lireLlc())
  await m('aValider', () => compterAValider())
  const ctx = await m('ctxEnvoi', () => lireContexteEnvoi('9120bfa6-b494-4ef6-aa7a-22288274acfb'))
  const jeton = await m('jeton', () => jetonMeta(moi))
  if (jeton && ctx?.compte) {
    await m('minimumJour', () => minimumJourMeta(jeton, ctx.compte!.id))
    await m('preparer', () => preparerEnvoi(jeton, ctx.campagne, ctx.audiences))
  }
  return Response.json(t, { headers: { 'Cache-Control': 'no-store' } })
}
