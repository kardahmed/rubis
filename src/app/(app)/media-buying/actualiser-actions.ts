'use server'

import { after } from 'next/server'
import { jetonMeta } from '@/lib/donnees-meta'
import { jetonTiktok } from '@/lib/donnees-tiktok'
import { comptesValables, fraicheur, type Fraicheur, type Plateforme } from '@/lib/fraicheur'
import { metaPret } from '@/lib/meta-cle'
import { lireToutMeta } from '@/lib/meta-lecture'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'
import { tiktokPret } from '@/lib/tiktok-cle'
import { lireToutTiktok } from '@/lib/tiktok-lecture'

// « Actualiser » sur Media buying (maquette validée par Ahmad le 27/12/2026).
const plateformeValable = (p: unknown): p is Plateforme => p === 'meta' || p === 'tiktok'

// L'heure des chiffres affichés : la page la redemande chaque minute, et se met à jour toute seule quand une lecture arrive.
export async function etatLecture(plateforme: Plateforme, comptes: string[], maximum: boolean): Promise<Fraicheur | null> {
  if (!plateformeValable(plateforme)) return null
  const { supabase, id } = await utilisateur()
  if (!id) return null
  return fraicheur(supabase, plateforme, comptesValables(comptes), Boolean(maximum))
}

export type Depart = { etat: 'lance' | 'frais' | 'limite' | 'reconnecter' | 'indisponible'; reprise?: string | null }

// Relire tout de suite chez la plateforme les comptes de la page : leurs campagnes, leurs chiffres du jour et leurs totaux.
// La lecture se fait après la réponse ; la page attend la nouvelle heure des chiffres, puis se met à jour.
export async function actualiser(plateforme: Plateforme, comptes: string[], maximum: boolean): Promise<Depart> {
  if (!plateformeValable(plateforme)) return { etat: 'indisponible' }
  const { supabase, id } = await utilisateur()
  if (!id) return { etat: 'indisponible' }
  const meta = plateforme === 'meta'
  if (!adminPret() || !(meta ? metaPret() : tiktokPret())) return { etat: 'indisponible' }
  const f = await fraicheur(supabase, plateforme, comptesValables(comptes), Boolean(maximum))
  if (!f.comptes.length) return { etat: 'indisponible' }
  if (f.reprise) return { etat: 'limite', reprise: f.reprise }
  // Lus il y a moins d'une minute : rien à relire, la page se met juste à jour.
  if (f.lu && Date.now() - Date.parse(f.lu) < 60_000) return { etat: 'frais' }
  const jeton = meta ? await jetonMeta(id) : await jetonTiktok(id)
  if (!jeton) return { etat: 'reconnecter' }
  const lire = f.comptes
  after(async () => {
    if (meta) await lireToutMeta(id, 60_000, { forcer: lire }).catch(() => null)
    else await lireToutTiktok(id, 60_000, { forcer: lire }).catch(() => null)
  })
  return { etat: 'lance' }
}
