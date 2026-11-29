import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'

// Arrivée depuis le lien d'un e-mail (mot de passe oublié) : ouvre la session, puis envoie vers la suite.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const suite = searchParams.get('suite') ?? '/tableau-de-bord'
  // Seulement une page de l'application, jamais une adresse extérieure.
  const cible = suite.startsWith('/') && !suite.startsWith('//') ? suite : '/tableau-de-bord'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(`${origin}${cible}`)
  }
  return NextResponse.redirect(`${origin}/connexion`)
}
