import { lireAccesClient } from '@/lib/donnees-acces'
import { estAMoi, reponseFichier, telecharger } from '@/lib/fichiers'
import { utilisateur } from '@/lib/supabase/server'

// La capture d'écran envoyée par le client bloqué, lue dans mon casier privé.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { supabase, id: moi } = await utilisateur()
  const { lien } = await lireAccesClient(id)
  const fichier = moi && lien?.capture && estAMoi(lien.capture, moi) ? await telecharger(supabase, lien.capture) : null
  return fichier ? reponseFichier(fichier) : new Response('Capture introuvable', { status: 404 })
}
