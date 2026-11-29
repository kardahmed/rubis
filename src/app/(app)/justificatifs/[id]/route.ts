import { estIdentifiant } from '@/lib/donnees'
import { estAMoi, reponseFichier, telecharger } from '@/lib/fichiers'
import { utilisateur } from '@/lib/supabase/server'

// Affiche l'image jointe à un paiement : chèque, reçu signé ou avis de virement.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return new Response('Connexion requise', { status: 401 })
  if (!estIdentifiant(id)) return new Response('Justificatif introuvable', { status: 404 })

  const { data } = await supabase.from('paiements').select('justificatif').eq('id', id).maybeSingle()
  const chemin = (data as { justificatif: string } | null)?.justificatif ?? ''
  const fichier = chemin && estAMoi(chemin, moi) ? await telecharger(supabase, chemin) : null
  return fichier ? reponseFichier(fichier) : new Response('Justificatif introuvable', { status: 404 })
}
