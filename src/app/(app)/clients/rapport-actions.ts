'use server'

import { createHash, randomBytes } from 'node:crypto'
import { estIdentifiant } from '@/lib/donnees'
import { periodeDe } from '@/lib/periodes'
import { utilisateur } from '@/lib/supabase/server'

// Le lien du rapport d'un client (onglet « Rapport », maquette validée le 17/12/2026) : il ouvre son rapport sans compte.
// Le jeton ne part qu'une fois, vers mon navigateur ; la base n'en garde que l'empreinte. La période est figée en dates.
export async function lienRapport(client: string, cle: string, du: string, au: string): Promise<{ jeton: string } | { probleme: string }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { probleme: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }
  if (!estIdentifiant(client)) return { probleme: 'Ce client est introuvable.' }
  const periode = periodeDe(cle, du || undefined, au || undefined)
  const jeton = randomBytes(24).toString('base64url')
  const empreinte = createHash('sha256').update(jeton).digest('hex')
  const { error } = await supabase.from('rapports_liens').insert({ client_id: client, empreinte, du: periode.depuis, au: periode.jusqua })
  if (error) return { probleme: 'Le lien n’a pas pu être créé. Réessaie.' }
  return { jeton }
}
