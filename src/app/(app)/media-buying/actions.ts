'use server'

import { jetonMeta } from '@/lib/donnees-meta'
import { apercuPubMeta, phraseErreurMeta } from '@/lib/meta-api'
import { metaPret } from '@/lib/meta-cle'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'

export type ApercuPub = { src: string; largeur: number; hauteur: number } | { probleme: string }

// Le créatif d'une pub « en grand » : l'aperçu que Meta donne de la pub, telle qu'elle passe dans le fil d'un téléphone.
// Rien n'est gardé : l'adresse de l'aperçu ne vaut que quelques heures, elle est redemandée à chaque ouverture.
export async function apercuPub(ad: string): Promise<ApercuPub> {
  if (!/^\d{1,32}$/.test(ad)) return { probleme: 'Pub inconnue.' }
  const { supabase, id } = await utilisateur()
  if (!id) return { probleme: 'Reconnecte-toi à Rubis.' }
  // La pub est bien une des miennes : la base ne montre que mes lignes.
  const { data } = await supabase.from('meta_ads').select('id').eq('id', ad).maybeSingle()
  if (!data) return { probleme: 'Pub inconnue.' }
  if (!metaPret() || !adminPret()) return { probleme: 'Meta n’est pas relié à Rubis.' }
  const jeton = await jetonMeta(id)
  if (!jeton) return { probleme: 'Meta a fermé la connexion. Reconnecte Meta dans Mes informations.' }
  try {
    return (await apercuPubMeta(jeton, ad)) ?? { probleme: 'Meta ne donne pas d’aperçu pour cette pub.' }
  } catch (e) {
    return { probleme: phraseErreurMeta(e) }
  }
}
