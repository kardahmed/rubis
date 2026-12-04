import { createHash } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { adminClient, adminPret } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

// Arrivée d'un client par son lien d'invitation. Le jeton du lien est comparé à l'empreinte gardée en base ;
// s'il est bon et pas expiré, la session du client s'ouvre et il va choisir son mot de passe.
export async function GET(request: NextRequest, { params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params
  const { origin } = new URL(request.url)
  const refus = NextResponse.redirect(`${origin}/invitation/expiree`)
  if (!adminPret() || !/^[A-Za-z0-9_-]{30,80}$/.test(jeton)) return refus

  const admin = adminClient()
  const empreinte = createHash('sha256').update(jeton).digest('hex')
  const { data: espace } = await admin.from('espaces').select('email,jeton_jusqua').eq('jeton', empreinte).maybeSingle()
  const jusqua = (espace as { email: string; jeton_jusqua: string | null } | null)?.jeton_jusqua
  if (!espace || !jusqua || Date.parse(jusqua) < Date.now()) return refus

  // Un lien de connexion à usage unique est créé pour ce compte, et ouvert tout de suite ici, côté serveur.
  const { data: lien, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: (espace as { email: string }).email })
  const empreinteLien = lien?.properties?.hashed_token
  if (error || !empreinteLien) return refus
  const supabase = await createClient()
  const { error: echec } = await supabase.auth.verifyOtp({ token_hash: empreinteLien, type: 'magiclink' })
  if (echec) return refus
  return NextResponse.redirect(`${origin}/bienvenue`)
}
