import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { SUPABASE_KEY, SUPABASE_URL, basePrete } from '@/lib/supabase/config'

// Pages ouvertes sans être connecté.
// « /api/meta/lecture » : la lecture de Meta lancée par une tâche planifiée (elle ne rend aucune donnée).
// « /r » : le rapport d'un client ouvert par son lien (17/12/2026), sans compte.
// « /partage » : la page Design d'un projet, ouverte par le designer avec son lien (18/12/2026), sans compte.
// « /acces » : le client donne l'accès à ses comptes, par son lien (01/01/2027), sans compte.
// « /api/demandes-site » : les demandes envoyées par le serveur d'ahmatkard.com, avec sa clé (27/12/2026).
// « /api/publications/media » : le fichier d'une publication, lu par Meta à l'envoi, par une adresse signée (31/12/2026).
// « /robots.txt » : lu par le robot de Meta avant de venir chercher ce fichier (31/12/2026).
const LIBRES = ['/connexion', '/confidentialite', '/suppression-des-donnees', '/mot-de-passe-oublie', '/auth', '/invitation', '/sante', '/api/meta/lecture', '/api/demandes-site', '/api/publications/media', '/manifest.webmanifest', '/robots.txt', '/r', '/partage', '/acces']
// Pages d'un compte client : son espace, et le choix de son mot de passe.
const DU_CLIENT = ['/espace', '/bienvenue', '/nouveau-mot-de-passe']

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

  // L'adresse nue : la page publique pour un visiteur, son espace pour une personne connectée (01/01/2027).
  const accueil = chemin === '/'
  if (!connecte && !libre && !accueil) return vers('/connexion')
  // Le compte d'un client porte la marque « client » : il n'entre que dans son espace, et moi je n'y entre pas.
  const client = (data?.claims?.app_metadata as { rubis?: string } | undefined)?.rubis === 'client'
  const chezLeClient = DU_CLIENT.some((p) => chemin === p || chemin.startsWith(`${p}/`))
  if (connecte && client && !chezLeClient && !libre) return vers('/espace')
  if (connecte && client && chemin === '/connexion') return vers('/espace')
  if (connecte && !client && (chemin === '/bienvenue' || chemin === '/espace' || chemin.startsWith('/espace/'))) return vers('/tableau-de-bord')
  if (connecte && (accueil || chemin === '/connexion')) return vers('/tableau-de-bord')
  return response
}

export const config = {
  // « carte/ » : les fonds de la carte de la page Ads (public/carte), sans donnée privée, lus aussi par le compte d'un client.
  matcher: ['/((?!_next/static|_next/image|carte/|favicon.ico|icon.png|apple-icon.png|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
