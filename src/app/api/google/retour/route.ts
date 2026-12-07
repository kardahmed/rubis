import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { connection, type NextRequest } from 'next/server'
import { adresseRetourGoogle, dossierParent } from '@/lib/donnees-drive'
import { ErreurGoogle, echangerCodeGoogle, enregistrerJetonGoogle, oublierJeton, profilGoogle } from '@/lib/google-api'
import { TEMOIN_GOOGLE, googlePret, memeEtatGoogle } from '@/lib/google-cle'
import { allerVers } from '@/lib/redirection'
import { adminClient, adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'

const PAGE = '/mes-informations/google'

// Retour de la fenêtre de Google. Le code s'échange contre un jeton côté serveur ; rien ne s'enregistre tant que
// la session de Rubis, le témoin du départ et l'accès au Drive ne sont pas vérifiés.
export async function GET(request: NextRequest) {
  await connection()
  const p = new URL(request.url).searchParams
  const { id: moi } = await utilisateur()
  if (!moi) return allerVers('/connexion')
  const fin = (etat: string) => {
    const reponse = allerVers(`${PAGE}?etat=${etat}`)
    reponse.headers.append('Set-Cookie', `${TEMOIN_GOOGLE}=; Path=/api/google; Max-Age=0; HttpOnly; Secure; SameSite=Lax`)
    reponse.headers.set('Cache-Control', 'no-store')
    return reponse
  }
  if (!googlePret() || !adminPret()) return fin('cle')
  if (p.get('error')) return fin(p.get('error') === 'access_denied' ? 'refus' : 'erreur')
  const attendu = (await cookies()).get(TEMOIN_GOOGLE)?.value ?? ''
  const code = p.get('code') ?? ''
  if (!code || !memeEtatGoogle(p.get('state') ?? '', attendu)) return fin('expire')

  try {
    const j = await echangerCodeGoogle(code, await adresseRetourGoogle())
    if (!j.portees.includes('https://www.googleapis.com/auth/drive')) return fin('drive')
    if (!j.durable) return fin('durable')
    const qui = await profilGoogle(j.acces)
    await enregistrerJetonGoogle(moi, j.durable)
    oublierJeton(moi)
    const { error } = await adminClient()
      .from('google_connexions')
      .upsert({ user_id: moi, email: qui.email.slice(0, 200), nom: qui.nom.slice(0, 160), connecte_le: new Date().toISOString(), erreur: '', erreur_le: null }, { onConflict: 'user_id' })
    if (error) throw new Error(error.message)
    // Le dossier « Clients Rubis » se crée tout de suite : il prouve que l'accès au Drive marche.
    await dossierParent(moi)
  } catch (e) {
    console.error('Google, retour de connexion :', e instanceof Error ? e.message.replace(/[A-Za-z0-9_.-]{40,}/g, '…') : 'erreur')
    return fin(e instanceof ErreurGoogle && e.genre === 'refus' ? 'secret' : 'erreur')
  }
  revalidatePath(PAGE)
  return fin('ok')
}
