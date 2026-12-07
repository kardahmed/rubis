import { connection } from 'next/server'
import { adresseRetourGoogle } from '@/lib/donnees-drive'
import { TEMOIN_GOOGLE, adresseFenetreGoogle, googlePret, nouvelEtatGoogle } from '@/lib/google-cle'
import { allerVers } from '@/lib/redirection'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'

// Départ vers la fenêtre de Google : « Connecter Google Drive » ou « Reconnecter ».
// Un témoin aléatoire part avec la demande, dans un cookie qu'aucun script ne lit ; au retour, il doit revenir à l'identique.
export async function GET() {
  await connection()
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return allerVers('/connexion')
  const { data } = await supabase.auth.getClaims()
  if ((data?.claims?.app_metadata as { rubis?: string } | undefined)?.rubis === 'client') return allerVers('/espace')
  if (!googlePret() || !adminPret()) return allerVers('/mes-informations/google?etat=cle')
  const etat = nouvelEtatGoogle()
  const reponse = new Response(null, { status: 307, headers: { Location: adresseFenetreGoogle(await adresseRetourGoogle(), etat), 'Cache-Control': 'no-store' } })
  reponse.headers.append('Set-Cookie', `${TEMOIN_GOOGLE}=${etat}; Path=/api/google; Max-Age=600; HttpOnly; Secure; SameSite=Lax`)
  return reponse
}
