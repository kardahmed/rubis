import { createHash } from 'node:crypto'
import { createServerClient } from '@supabase/ssr'
import type { NextRequest } from 'next/server'
import { allerVers } from '@/lib/redirection'
import { adminClient, adminPret } from '@/lib/supabase/admin'
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/supabase/config'

// Arrivée d'un client (ou d'un project manager de son agence) par son lien d'invitation. Le jeton du lien est comparé à l'empreinte gardée en base ;
// s'il est bon et pas expiré, la session du client s'ouvre et il va choisir son mot de passe.
// Les cookies de session sont écrits sur la réponse elle-même : c'est elle qui part au navigateur avec la redirection.
export async function GET(request: NextRequest, { params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params
  const refus = allerVers('/invitation/expiree')
  if (!adminPret() || !/^[A-Za-z0-9_-]{30,80}$/.test(jeton)) return refus

  const admin = adminClient()
  const empreinte = createHash('sha256').update(jeton).digest('hex')
  const { data: espace, error: lecture } = await admin.from('espaces').select('email,jeton_jusqua').eq('jeton', empreinte).maybeSingle()
  let lu = espace as { email: string; jeton_jusqua: string | null } | null
  if (lecture) console.error(JSON.stringify({ level: 'error', message: `invitation : lecture de l'espace impossible (${lecture.message})`, timestamp: new Date().toISOString() }))
  // Sinon, le lien d'un project manager de l'équipe d'une agence (27/12/2026) : même arrivée, dans l'espace de son agence.
  if (!lu) {
    const { data: membre } = await admin.from('espace_membres').select('email,jeton_jusqua').eq('jeton', empreinte).maybeSingle()
    lu = membre as { email: string; jeton_jusqua: string | null } | null
  }
  if (!lu || !lu.jeton_jusqua || Date.parse(lu.jeton_jusqua) < Date.now()) {
    console.warn(JSON.stringify({ level: 'warn', message: `invitation : jeton ${lu ? 'expiré' : 'inconnu'}`, timestamp: new Date().toISOString() }))
    return refus
  }

  // Un lien de connexion à usage unique est créé pour ce compte, et ouvert tout de suite ici, côté serveur.
  const { data: lien, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: lu.email })
  const empreinteLien = lien?.properties?.hashed_token
  if (error || !empreinteLien) {
    console.error(JSON.stringify({ level: 'error', message: `invitation : lien de connexion impossible (${error?.message ?? 'sans empreinte'})`, timestamp: new Date().toISOString() }))
    return refus
  }

  const aEcrire: { name: string; value: string; options: Record<string, unknown> }[] = []
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (liste) => {
        aEcrire.push(...liste)
      },
    },
  })
  const { error: echec } = await supabase.auth.verifyOtp({ token_hash: empreinteLien, type: 'email' })
  if (echec) {
    console.error(JSON.stringify({ level: 'error', message: `invitation : ouverture de session impossible (${echec.message})`, timestamp: new Date().toISOString() }))
    return refus
  }
  console.log(JSON.stringify({ level: 'info', message: `invitation : session ouverte, ${aEcrire.length} cookies`, timestamp: new Date().toISOString() }))

  const reponse = allerVers('/bienvenue')
  for (const { name, value, options } of aEcrire) {
    const o = options as { path?: string; maxAge?: number; sameSite?: string | boolean; secure?: boolean; httpOnly?: boolean }
    const morceaux = [`${name}=${encodeURIComponent(value)}`, `Path=${o.path ?? '/'}`]
    if (typeof o.maxAge === 'number') morceaux.push(`Max-Age=${o.maxAge}`)
    morceaux.push(`SameSite=${typeof o.sameSite === 'string' ? o.sameSite : 'Lax'}`)
    morceaux.push('Secure')
    if (o.httpOnly) morceaux.push('HttpOnly')
    reponse.headers.append('Set-Cookie', morceaux.join('; '))
  }
  return reponse
}
