import type { AccesPlateforme, Partenaires } from './acces'
import { createClient } from './supabase/server'
import type { Client } from './types'

// Lectures de l'espace d'un client. Un compte client ne lit aucune table : il appelle les fonctions « espace_… »
// de la base, qui ne rendent que ce qui le concerne, sans coût, sans compte pub, sans taux ni marge.

export type MonEspace = {
  client: Pick<
    Client,
    'id' | 'type' | 'nom' | 'nif' | 'nis' | 'rc' | 'article_imposition' | 'contact' | 'adresse' | 'telephone' | 'email' | 'budget_ads' | 'voit_adsets' | 'plateformes' | 'tracking_ok_le'
  >
  agence: { nom: string; telephone: string; email: string; partenaires: Partenaires } | null
  acces: AccesPlateforme[]
}

// Le client connecté, son agence et où en sont ses accès. Rien si le compte n'est relié à aucun client.
export async function lireMonEspace(): Promise<MonEspace | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_moi')
  if (error) throw new Error(`Lecture de l’espace : ${error.message}`)
  return (data as MonEspace | null) ?? null
}
