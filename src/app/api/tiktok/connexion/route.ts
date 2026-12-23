import { connection } from 'next/server'
import { adresseRetourTiktok } from '@/lib/donnees-tiktok'
import { allerVers } from '@/lib/redirection'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'
import { TEMOIN_TIKTOK, adresseFenetreTiktok, nouvelEtatTiktok, tiktokPret } from '@/lib/tiktok-cle'

// Départ vers la fenêtre de TikTok : « Connecter TikTok », « Reconnecter » ou « Modifier les comptes donnés ».
// Un témoin aléatoire part avec la demande, dans un cookie que le navigateur ne montre à aucun script : au retour, la
// réponse n'est acceptée que si elle le rapporte à l'identique.
export async function GET() {
  await connection()
  const { id: moi } = await utilisateur()
  if (!moi) return allerVers('/connexion')
  if (!tiktokPret() || !adminPret()) return allerVers('/mes-informations/tiktok?etat=cle')

  const etat = nouvelEtatTiktok()
  const reponse = new Response(null, { status: 307, headers: { Location: adresseFenetreTiktok(await adresseRetourTiktok(), etat), 'Cache-Control': 'no-store' } })
  reponse.headers.append('Set-Cookie', `${TEMOIN_TIKTOK}=${etat}; Path=/api/tiktok; Max-Age=600; HttpOnly; Secure; SameSite=Lax`)
  return reponse
}
