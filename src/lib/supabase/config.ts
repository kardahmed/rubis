// Adresse et clé publique du projet Supabase, lues dans les variables d'environnement.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''

// Faux tant que la base n'est pas branchée : l'application affiche alors un message clair.
export const basePrete = () => Boolean(SUPABASE_URL && SUPABASE_KEY)
