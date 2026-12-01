import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { SUPABASE_KEY, SUPABASE_URL, basePrete } from '@/lib/supabase/config'

// Pages ouvertes sans être connecté.
const LIBRES = ['/connexion', '/mot-de-passe-oublie', '/auth', '/sante', '/manifest.webmanifest']

// Avant chaque page : rafraîchit la session, renvoie vers la connexion si personne n'est connecté.
export async function proxy(request: NextRequest) {
  if (!basePrete()) return NextResponse.next({ request })

  let response = NextResponse.next({ request })
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        Object.entries(headers).forEach(([cle, valeur]) => response.headers.set(cle, valeur))
      },
    },
  })

  const { data } = await supabase.auth.getClaims()
  const connecte = Boolean(data?.claims)
  const chemin = request.nextUrl.pathname
  const libre = LIBRES.some((p) => chemin === p || chemin.startsWith(`${p}/`))

  const vers = (cible: string) => {
    const url = request.nextUrl.clone()
    url.pathname = cible
    url.search = ''
    const redirection = NextResponse.redirect(url)
    // Garde les cookies de session rafraîchis sur la redirection.
    response.cookies.getAll().forEach((c) => redirection.cookies.set(c))
    return redirection
  }

  if (!connecte && !libre) return vers('/connexion')
  if (connecte && chemin === '/connexion') return vers('/tableau-de-bord')
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
