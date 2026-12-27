import { createHash, timingSafeEqual } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { connection } from 'next/server'
import { estIdentifiant } from '@/lib/donnees'
import { texte } from '@/lib/format'
import { adminClient, adminPret } from '@/lib/supabase/admin'

// L'entrée des demandes d'ahmatkard.com. Le serveur du site l'appelle avec la clé partagée DEMANDES_SITE_CLE, posée des deux
// côtés dans les variables de l'hébergement ; le navigateur d'un visiteur ne la voit jamais. Elle ne rend aucune donnée.
const CLE = process.env.DEMANDES_SITE_CLE ?? ''
const FORMULAIRES = ['contact', 'revenue_audit', 'paid_media', 'team_training', 'coaching']
const TAILLE_MAX = 32 * 1024

const empreinte = (t: string) => createHash('sha256').update(t).digest()
const rendre = (statut: number, corps: object) => Response.json(corps, { status: statut, headers: { 'Cache-Control': 'no-store' } })
const lire = (v: unknown, max: number) => (typeof v === 'string' ? texte(v, max) : '')

export async function POST(request: Request) {
  await connection()
  if (CLE.length < 32 || !adminPret()) return rendre(503, { ok: false })
  const recue = (request.headers.get('authorization') ?? '').replace(/^Bearer /, '')
  if (!timingSafeEqual(empreinte(recue), empreinte(CLE))) return rendre(401, { ok: false })

  const brut = await request.text()
  if (brut.length > TAILLE_MAX) return rendre(413, { ok: false })
  let d: Record<string, unknown>
  try {
    const lu: unknown = JSON.parse(brut)
    if (!lu || typeof lu !== 'object' || Array.isArray(lu)) return rendre(400, { ok: false })
    d = lu as Record<string, unknown>
  } catch {
    return rendre(400, { ok: false })
  }

  const cle = lire(d.cle, 36)
  const formulaire = lire(d.formulaire, 40)
  const nom = lire(d.nom, 160)
  const email = lire(d.email, 254)
  const telephone = lire(d.telephone, 40)
  if (!estIdentifiant(cle) || !FORMULAIRES.includes(formulaire) || !nom || !(email || telephone)) return rendre(400, { ok: false })
  const reponses = (Array.isArray(d.reponses) ? d.reponses : [])
    .slice(0, 60)
    .map((r: unknown) => {
      const x = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>
      return { question: lire(x.question, 200), reponse: lire(x.reponse, 2000) }
    })
    .filter((r) => r.question && r.reponse)

  const admin = adminClient()
  // Rubis n'a qu'un propriétaire : celui du profil. Sans profil unique, la demande n'est rattachée à personne, donc refusée.
  const { data: profils } = await admin.from('profil').select('user_id').limit(2)
  if (profils?.length !== 1) return rendre(503, { ok: false })

  const { error } = await admin.from('demandes_site').insert({
    user_id: profils[0].user_id as string,
    cle,
    formulaire,
    besoin: lire(d.besoin, 80),
    nom,
    societe: lire(d.societe, 160),
    email,
    telephone,
    message: lire(d.message, 4000),
    reponses,
    langue: d.langue === 'en' ? 'en' : 'fr',
  })
  // Déjà reçue (code 23505) : le site a renvoyé la même demande.
  if (error?.code === '23505') return rendre(200, { ok: true, doublon: true })
  if (error) return rendre(503, { ok: false })
  revalidatePath('/', 'layout')
  return rendre(201, { ok: true })
}
