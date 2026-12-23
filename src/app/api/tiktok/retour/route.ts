import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { connection, type NextRequest } from 'next/server'
import { enregistrerConnexionTiktok, noterTiktok } from '@/lib/donnees-tiktok'
import { allerVers } from '@/lib/redirection'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'
import { ErreurTiktok, echangerCodeTiktok } from '@/lib/tiktok-api'
import { TEMOIN_TIKTOK, memeEtatTiktok, tiktokPret } from '@/lib/tiktok-cle'
import { lireListeTiktok } from '@/lib/tiktok-lecture'

const PAGE = '/mes-informations/tiktok'

// Retour de la fenêtre de TikTok. Le code reçu s'échange contre un jeton, côté serveur, avec le Secret de l'application.
// Rien n'est enregistré tant que la session de Rubis et le témoin du départ ne sont pas vérifiés.
export async function GET(request: NextRequest) {
  await connection()
  const p = new URL(request.url).searchParams
  const { id: moi } = await utilisateur()
  if (!moi) return allerVers('/connexion')

  // Dans tous les cas, le témoin du départ est effacé : il ne sert qu'une fois.
  const fin = (etat: string) => {
    const reponse = allerVers(`${PAGE}?etat=${etat}`)
    reponse.headers.append('Set-Cookie', `${TEMOIN_TIKTOK}=; Path=/api/tiktok; Max-Age=0; HttpOnly; Secure; SameSite=Lax`)
    reponse.headers.set('Cache-Control', 'no-store')
    return reponse
  }
  if (!tiktokPret() || !adminPret()) return fin('cle')
  const attendu = (await cookies()).get(TEMOIN_TIKTOK)?.value ?? ''
  if (!memeEtatTiktok(p.get('state') ?? '', attendu)) return fin('expire')
  // TikTok rend le code sous « auth_code » (et parfois aussi sous « code »). Sans code : la fenêtre a été fermée sans accepter.
  const code = p.get('auth_code') ?? p.get('code') ?? ''
  if (!code) return fin('refus')

  let etat = 'ok'
  const debut = new Date().toISOString()
  try {
    const recu = await echangerCodeTiktok(code)
    await enregistrerConnexionTiktok(moi, { nom: '', portees: recu.portees.slice(0, 100) }, recu.jeton)
    // La connexion est faite. La liste des comptes se lit tout de suite ; si elle échoue, « Lire maintenant » la relira.
    await lireListeTiktok(moi, recu.jeton).catch(async (e) => {
      etat = 'liste'
      await noterTiktok(moi, 'liste', '', debut, e)
    })
  } catch (e) {
    // Jamais le jeton ni le code dans un journal : seulement le message, sans ce qui ressemble à une clé.
    console.error('TikTok, retour de connexion :', e instanceof Error ? e.message.replace(/[A-Za-z0-9_|-]{24,}/g, '…') : 'erreur')
    await noterTiktok(moi, 'connexion', '', debut, e)
    // TikTok ne reconnaît pas l'application : c'est la valeur posée chez l'hébergeur qu'il faut revoir.
    return fin(e instanceof ErreurTiktok && /secret|app_id|app id/i.test(e.message) ? 'secret' : 'erreur')
  }
  revalidatePath(PAGE)
  return fin(etat)
}
