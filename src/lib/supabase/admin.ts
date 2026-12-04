import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL } from './config'

// Clé secrète du projet Supabase : lue dans les variables d'environnement du serveur, jamais envoyée au navigateur
// (son nom ne commence pas par NEXT_PUBLIC_). Elle sert à une seule chose : créer le compte d'un client et lui ouvrir
// son lien d'invitation. Ce fichier ne s'importe que depuis une action serveur ou une route.
const CLE = process.env.SUPABASE_SECRET_KEY ?? ''

export const adminPret = () => Boolean(SUPABASE_URL && CLE)

export const adminClient = () => createClient(SUPABASE_URL, CLE, { auth: { persistSession: false, autoRefreshToken: false } })
