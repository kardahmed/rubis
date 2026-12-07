'use server'

import { lireDrive, visuelDe, type FichierDrive } from '@/lib/drive'
import { utilisateur } from '@/lib/supabase/server'

export type Apercu = { fichiers: FichierDrive[]; probleme: string | null }

// L'aperçu du créatif d'un ad : ce que Rubis trouve dans le lien Drive, partagé « Tout le monde avec le lien ».
// Pour quelqu'un de connecté seulement ; Rubis ne lit que des adresses de Drive.
export async function apercuDrive(url: string): Promise<Apercu> {
  const { id } = await utilisateur()
  if (!id) return { fichiers: [], probleme: 'Reconnecte-toi pour voir le créatif.' }
  if (typeof url !== 'string' || !url) return { fichiers: [], probleme: null }
  const lu = await lireDrive(url.slice(0, 500))
  if (lu.probleme) return lu
  const choix = visuelDe(lu.fichiers)
  return { fichiers: lu.fichiers.slice(0, 12), probleme: typeof choix === 'string' ? choix : null }
}
