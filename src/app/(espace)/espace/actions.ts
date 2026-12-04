'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { PLATEFORMES } from '@/lib/ads'
import { estIdentifiant } from '@/lib/donnees'
import { lireMontant, saisies, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const SESSION = 'Votre session a expiré. Reconnectez-vous, puis réessayez.'

// Actions de l'espace d'un client. Chacune passe par une fonction « espace_… » de la base,
// qui retrouve le client d'après le compte connecté : rien ne vient du formulaire pour dire qui il est.

// Le client dit « C'est fait » pour le partage des accès d'une plateforme.
export async function accesFait(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const plateforme = PLATEFORMES.find((p) => p === formData.get('plateforme'))
  if (!moi || !plateforme) return
  await supabase.rpc('espace_acces_fait', { p_plateforme: plateforme })
  revalidatePath('/espace', 'layout')
}

// Une entreprise crée son bon de commande : le budget seulement. Il attend l'accord de son agence.
export async function creerBonDeCommande(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const budget = lireMontant(formData.get('budget'))
  if (budget <= 0) return { erreur: 'Indiquez votre budget publicitaire.', valeurs }
  const { data, error } = await supabase.rpc('espace_creer_bc', { p_budget: budget })
  if (error || !data)
    return { erreur: /attendent/.test(error?.message ?? '') ? 'Plusieurs bons de commande attendent déjà la réponse de votre agence.' : 'Le bon de commande n’a pas pu être créé. Réessayez.', valeurs }
  revalidatePath('/espace', 'layout')
  redirect(`/espace/devis/bc/${data as string}`)
}

// Une entreprise demande une campagne, avec ses mots.
export async function demanderCampagne(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const demande = texte(formData.get('texte'), 1000)
  if (!demande) return { erreur: 'Écrivez votre demande.', valeurs }
  const { error } = await supabase.rpc('espace_demander_campagne', { p_texte: demande })
  if (error) return { erreur: /attendent/.test(error.message) ? 'Plusieurs demandes attendent déjà la réponse de votre agence.' : 'Votre demande n’a pas pu être envoyée. Réessayez.', valeurs }
  revalidatePath('/espace', 'layout')
  redirect('/espace/ads')
}

// Le client accepte un devis envoyé par son agence : son accord est enregistré avec sa date.
export async function accepterDevis(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Ce devis est introuvable.' }
  const { error } = await supabase.rpc('espace_accepter_devis', { p_devis: id })
  if (error)
    return {
      erreur: /expiré/.test(error.message)
        ? 'Cette offre a expiré : demandez un nouveau devis à votre agence.'
        : /attend pas/.test(error.message)
          ? 'Ce devis n’attend plus votre accord.'
          : 'Votre accord n’a pas pu être enregistré. Réessayez.',
    }
  revalidatePath('/espace', 'layout')
  return { ok: 'Votre accord est enregistré.' }
}
