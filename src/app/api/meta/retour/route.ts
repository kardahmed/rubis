import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { connection, type NextRequest } from 'next/server'
import { adresseRetourMeta, enregistrerConnexionMeta } from '@/lib/donnees-meta'
import { allongerJeton, echangerCode, examinerJeton, lirePermissions, lireProfilMeta } from '@/lib/meta-api'
import { TEMOIN, identifiantMeta, memeEtat, metaPret } from '@/lib/meta-cle'
import { lireListeMeta } from '@/lib/meta-lecture'
import { allerVers } from '@/lib/redirection'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'

const PAGE = '/mes-informations/meta'

// Retour de la fenêtre de Meta. Le code reçu s'échange contre un jeton, côté serveur, avec la clé secrète de l'application.
// Rien n'est enregistré tant que tout n'est pas vérifié : la session de Rubis, le témoin du départ, et le jeton lui-même
// (Meta confirme qu'il est valable, pour notre application, pour la personne qui vient de se connecter).
export async function GET(request: NextRequest) {
  await connection()
  const p = new URL(request.url).searchParams
  const { id: moi } = await utilisateur()
  if (!moi) return allerVers('/connexion')

  // Dans tous les cas, le témoin du départ est effacé : il ne sert qu'une fois.
  const fin = (etat: string) => {
    const reponse = allerVers(`${PAGE}?etat=${etat}`)
    reponse.headers.append('Set-Cookie', `${TEMOIN}=; Path=/api/meta; Max-Age=0; HttpOnly; Secure; SameSite=Lax`)
    reponse.headers.set('Cache-Control', 'no-store')
    return reponse
  }
  if (!metaPret() || !adminPret()) return fin('cle')
  // La personne a fermé la fenêtre ou refusé : Meta le dit dans l'adresse.
  if (p.get('error')) return fin(p.get('error') === 'access_denied' || p.get('error_reason') === 'user_denied' ? 'refus' : 'erreur')

  const code = p.get('code') ?? ''
  const attendu = (await cookies()).get(TEMOIN)?.value ?? ''
  if (!code || !memeEtat(p.get('state') ?? '', attendu)) return fin('expire')

  let etat = 'ok'
  try {
    const court = await echangerCode(code, await adresseRetourMeta())
    // Le jeton reçu peut être court (quelques heures) : il s'échange contre un long. Si Meta refuse l'échange, on garde le premier.
    const long = await allongerJeton(court.jeton).catch(() => court)
    const jeton = long.jeton
    const [examen, qui, permissions] = await Promise.all([examinerJeton(jeton), lireProfilMeta(jeton), lirePermissions(jeton)])
    if (!examen.valable || examen.app !== identifiantMeta() || !qui.id || (examen.personne && examen.personne !== qui.id)) return fin('erreur')
    const expire = examen.expire ?? (long.dure > 0 ? new Date(Date.now() + long.dure * 1000).toISOString() : null)
    await enregistrerConnexionMeta(moi, { meta_id: qui.id, nom: qui.nom.slice(0, 160), accordees: permissions.accordees, refusees: permissions.refusees, expire_le: expire }, jeton)
    // La connexion est faite. La liste des comptes et des pages se lit tout de suite ; si elle échoue, « Lire maintenant » la relira.
    await lireListeMeta(moi, jeton).catch(() => {
      etat = 'liste'
    })
  } catch (e) {
    // Jamais le jeton ni le code dans un journal : seulement le message, sans ce qui ressemble à une clé.
    console.error('Meta, retour de connexion :', e instanceof Error ? e.message.replace(/[A-Za-z0-9_|-]{24,}/g, '…') : 'erreur')
    return fin('erreur')
  }
  revalidatePath(PAGE)
  return fin(etat)
}
