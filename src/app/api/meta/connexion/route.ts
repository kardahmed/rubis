import { connection, type NextRequest } from 'next/server'
import { adresseRetourMeta } from '@/lib/donnees-meta'
import { TEMOIN, adresseFenetre, metaPret, nouvelEtat } from '@/lib/meta-cle'
import { allerVers } from '@/lib/redirection'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'

// Départ vers la fenêtre de Meta : « Connecter Meta », « Reconnecter » ou « Modifier les comptes donnés ».
// Un témoin aléatoire part avec la demande, dans un cookie que le navigateur ne montre à aucun script :
// au retour, la réponse n'est acceptée que si elle le rapporte à l'identique.
export async function GET(request: NextRequest) {
  await connection()
  const { id: moi } = await utilisateur()
  if (!moi) return allerVers('/connexion')
  if (!metaPret() || !adminPret()) return allerVers('/mes-informations/meta?etat=cle')

  const etat = nouvelEtat()
  const redemander = new URL(request.url).searchParams.get('redemander') === '1'
  const reponse = new Response(null, { status: 307, headers: { Location: adresseFenetre(await adresseRetourMeta(), etat, redemander), 'Cache-Control': 'no-store' } })
  reponse.headers.append('Set-Cookie', `${TEMOIN}=${etat}; Path=/api/meta; Max-Age=600; HttpOnly; Secure; SameSite=Lax`)
  return reponse
}
