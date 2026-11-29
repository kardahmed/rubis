import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { SUPABASE_KEY, SUPABASE_URL } from './config'

// Client Supabase côté serveur. Un nouveau client par requête : la session vit dans les cookies.
export async function createClient() {
  const cookieStore = await cookies()
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Appelé pendant le rendu d'une page : les cookies ne s'écrivent pas ici,
          // c'est le proxy qui rafraîchit la session.
        }
      },
    },
  })
}

// Identifiant de la personne connectée, ou null.
export async function utilisateur() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  return { supabase, id: (data?.claims?.sub as string | undefined) ?? null }
}
