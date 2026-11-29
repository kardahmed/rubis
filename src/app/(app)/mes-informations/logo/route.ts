import { estAMoi, reponseFichier, telecharger } from '@/lib/fichiers'
import { utilisateur } from '@/lib/supabase/server'

// Affiche le logo enregistré dans « Mes informations ».
export async function GET() {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return new Response('Connexion requise', { status: 401 })
  const { data } = await supabase.from('profil').select('logo').maybeSingle()
  const chemin = (data as { logo: string } | null)?.logo ?? ''
  const fichier = chemin && estAMoi(chemin, moi) ? await telecharger(supabase, chemin) : null
  return fichier ? reponseFichier(fichier) : new Response('Aucun logo', { status: 404 })
}
