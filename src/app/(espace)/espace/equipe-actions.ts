'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { lireMonEspace } from '@/lib/espace-client'
import { inviterMembre, lireAgenceEquipe, renvoyerInvitation, retirerMembre, saisieMembre, type EtatEquipe } from '@/lib/equipe'
import { saisies } from '@/lib/format'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const SESSION = 'Votre session a expiré. Reconnectez-vous, puis réessayez.'
const INDISPONIBLE = 'L’invitation n’est pas disponible pour le moment. Écrivez à votre agence.'

// L'équipe de l'agence (maquette validée le 27/12/2026), gérée par son propriétaire : inviter un project manager, lui renvoyer
// son lien, le retirer, confier un client. Un project manager n'y a pas accès.

// Le propriétaire de l'agence connecté, retrouvé par la base d'après son compte (jamais d'après le formulaire).
async function agenceDuProprietaire() {
  const { id: moi } = await utilisateur()
  if (!moi) return null
  const espace = await lireMonEspace()
  if (!espace || espace.client.type !== 'agence' || espace.membre) return null
  return lireAgenceEquipe(espace.client.id)
}

export async function inviterMembreEspace(_: EtatEquipe, formData: FormData): Promise<EtatEquipe> {
  const valeurs = { ...saisies(formData), client: formData.getAll('client').map(String).join(',') }
  if (!adminPret()) return { erreur: INDISPONIBLE, valeurs }
  const agence = await agenceDuProprietaire()
  if (!agence) return { erreur: SESSION, valeurs }
  const saisie = saisieMembre(formData, 'vous')
  if ('erreur' in saisie) return { erreur: saisie.erreur, valeurs }
  const etat = await inviterMembre(agence, saisie, 'vous')
  if (etat.erreur) return { ...etat, valeurs }
  revalidatePath('/espace', 'layout')
  return etat
}

export async function renvoyerInvitationEspace(_: EtatEquipe, formData: FormData): Promise<EtatEquipe> {
  if (!adminPret()) return { erreur: INDISPONIBLE }
  const agence = await agenceDuProprietaire()
  if (!agence) return { erreur: SESSION }
  const etat = await renvoyerInvitation(agence, String(formData.get('membre') ?? ''), 'vous')
  if (!etat.erreur) revalidatePath('/espace', 'layout')
  return etat
}

export async function retirerMembreEspace(_: Etat, formData: FormData): Promise<Etat> {
  if (!adminPret()) return { erreur: INDISPONIBLE }
  const agence = await agenceDuProprietaire()
  if (!agence) return { erreur: SESSION }
  if (!(await retirerMembre(agence, String(formData.get('membre') ?? '')))) return { erreur: 'Ce membre n’a pas pu être retiré. Réessayez.' }
  revalidatePath('/espace', 'layout')
  redirect('/espace/equipe')
}

// Confier un client à un project manager, ou le reprendre (vide) : la base vérifie que c'est bien le propriétaire.
export async function confierClientEspace(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const client = String(formData.get('client_id') ?? '')
  const membre = String(formData.get('pm') ?? '')
  if (!estIdentifiant(client) || (membre && !estIdentifiant(membre))) return { erreur: 'Ce client est introuvable.' }
  const { error } = await supabase.rpc('espace_confier_client', { p_client: client, p_membre: membre || null })
  if (error) return { erreur: 'Le project manager n’a pas pu être changé. Réessayez.' }
  revalidatePath('/espace', 'layout')
  redirect('/espace/clients')
}
