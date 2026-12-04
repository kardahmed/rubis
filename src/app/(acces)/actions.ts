'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { texte } from '@/lib/format'
import { createClient, utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

export async function seConnecter(_: Etat, formData: FormData): Promise<Etat> {
  const email = texte(formData.get('email'), 200)
  const mdp = String(formData.get('mdp') ?? '')
  if (!email || !mdp) return { erreur: 'Saisis ton adresse e-mail et ton mot de passe.', valeurs: { email } }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password: mdp })
  if (error) return { erreur: 'Adresse e-mail ou mot de passe incorrect.', valeurs: { email } }

  redirect('/tableau-de-bord')
}

export async function seDeconnecter() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/connexion')
}

export async function demanderMotDePasse(_: Etat, formData: FormData): Promise<Etat> {
  const email = texte(formData.get('email'), 200)
  if (!email) return { erreur: 'Saisis ton adresse e-mail.' }

  const origine = (await headers()).get('origin') ?? ''
  const supabase = await createClient()
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origine}/auth/retour?suite=/nouveau-mot-de-passe`,
  })
  // Même réponse que l'adresse existe ou non : on ne révèle pas qui a un compte.
  return { ok: 'Si cette adresse est la tienne, un e-mail vient de partir. Ouvre le lien qu’il contient.' }
}

export async function changerMotDePasse(_: Etat, formData: FormData): Promise<Etat> {
  const mdp = String(formData.get('mdp') ?? '')
  if (mdp.length < 8) return { erreur: 'Choisis un mot de passe d’au moins 8 caractères.' }

  const { supabase, id } = await utilisateur()
  if (!id) return { erreur: 'Le lien a expiré. Redemande un e-mail.' }

  const { error } = await supabase.auth.updateUser({ password: mdp })
  if (error) return { erreur: 'Le mot de passe n’a pas pu être changé. Réessaie.' }

  redirect('/tableau-de-bord')
}

// Première connexion d'un client : il choisit son mot de passe, puis entre dans son espace.
export async function choisirMotDePasse(_: Etat, formData: FormData): Promise<Etat> {
  const mdp = String(formData.get('mdp') ?? '')
  if (mdp.length < 8) return { erreur: 'Choisissez un mot de passe d’au moins 8 caractères.' }

  const { supabase, id } = await utilisateur()
  if (!id) return { erreur: 'Ce lien a expiré. Demandez un nouveau lien à votre agence.' }

  const { error } = await supabase.auth.updateUser({ password: mdp })
  if (error) return { erreur: 'Le mot de passe n’a pas pu être enregistré. Réessayez.' }
  // C'est sa première connexion, et son lien d'invitation ne sert plus.
  await supabase.rpc('espace_mot_de_passe_choisi')

  redirect('/espace')
}
