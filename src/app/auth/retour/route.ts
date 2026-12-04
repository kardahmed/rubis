import type { NextRequest } from 'next/server'
import { allerVers } from '@/lib/redirection'
import { createClient } from '@/lib/supabase/server'

// Arrivée depuis le lien d'un e-mail (mot de passe oublié) : ouvre la session, puis envoie vers la suite.
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get('code')
  const suite = searchParams.get('suite') ?? '/tableau-de-bord'
  // Seulement une page de l'application, jamais une adresse extérieure : un chemin simple, sans « // » ni barre inversée.
  const cible = /^\/[\w-]+(\/[\w-]+)*$/.test(suite) ? suite : '/tableau-de-bord'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return allerVers(cible)
  }
  return allerVers('/connexion')
}
