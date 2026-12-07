import { metaPret } from './meta-cle'
import { lireToutMeta } from './meta-lecture'
import { adminClient, adminPret } from './supabase/admin'
import { basePrete } from './supabase/config'

// Le serveur vient de démarrer (redéploiement, redémarrage) : une lecture de Meta qui tournait avant lui a été coupée,
// et son verrou est resté posé. Vingt secondes après le démarrage, les verrous plus vieux que ce démarrage sont levés
// et la lecture repart toute seule : elle reprend là où l'autre s'est arrêtée.
// Rien ne bloque le démarrage, et rien ne remonte si la base ou Meta ne répond pas.
export function reprendreLecturesMeta() {
  if (!basePrete() || !metaPret() || !adminPret()) return
  const demarrage = new Date().toISOString()
  const minuteur = setTimeout(async () => {
    try {
      const admin = adminClient()
      // Un verrou posé après ce démarrage appartient à une lecture bien vivante : on n'y touche pas.
      await admin.from('meta_connexions').update({ lecture_debut: null }).lt('lecture_debut', demarrage)
      const { data } = await admin.from('meta_connexions').select('user_id')
      for (const c of (data ?? []) as { user_id: string }[]) await lireToutMeta(c.user_id, 4 * 60_000).catch(() => null)
    } catch {
      // Le serveur tourne très bien sans cette reprise : la lecture de l'heure suivante la fera.
    }
  }, 20_000)
  minuteur.unref?.()
}
