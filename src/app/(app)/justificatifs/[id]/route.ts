import { estIdentifiant } from '@/lib/donnees'
import { estAMoi, reponseFichier, telecharger } from '@/lib/fichiers'
import { utilisateur } from '@/lib/supabase/server'

// Pièces d'un paiement : l'image jointe (chèque, reçu signé, avis de virement),
// et pour un chèque, le bordereau de dépôt (?piece=depot) ou l'avis de rejet (?piece=rejet).
const COLONNES = { paiement: 'justificatif', depot: 'depot_justificatif', rejet: 'rejet_justificatif' } as const

export async function GET(requete: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return new Response('Connexion requise', { status: 401 })
  if (!estIdentifiant(id)) return new Response('Justificatif introuvable', { status: 404 })
  const demande = new URL(requete.url).searchParams.get('piece')
  const colonne = COLONNES[demande === 'depot' || demande === 'rejet' ? demande : 'paiement']

  // La photo d'un chèque encaissé par la LLC (?llc=1, 30/12/2026).
  const { data } = new URL(requete.url).searchParams.get('llc')
    ? await supabase.from('llc_paiements').select('justificatif').eq('id', id).maybeSingle()
    : await supabase.from('paiements').select(colonne).eq('id', id).maybeSingle()
  const chemin = (data as Record<string, string> | null)?.[new URL(requete.url).searchParams.get('llc') ? 'justificatif' : colonne] ?? ''
  const fichier = chemin && estAMoi(chemin, moi) ? await telecharger(supabase, chemin) : null
  return fichier ? reponseFichier(fichier) : new Response('Justificatif introuvable', { status: 404 })
}
