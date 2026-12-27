'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant, lireClient } from '@/lib/donnees'
import { inviterMembre, lireAgenceEquipe, renvoyerInvitation, retirerMembre, saisieMembre, type EtatEquipe } from '@/lib/equipe'
import { saisies } from '@/lib/format'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const SESSION = 'Ta session a expiré. Reconnecte-toi, puis réessaie.'
const CLE = 'Il manque la clé secrète Supabase dans les variables de l’hébergement (SUPABASE_SECRET_KEY). Sans elle, Rubis ne peut pas créer le compte d’un project manager.'

// L'équipe d'une agence (maquette validée le 27/12/2026), de mon côté : sur sa fiche (onglet « Espace client »), j'invite,
// je renvoie un lien et je retire un project manager ; dans « Ses clients », je change le project manager d'un client.

// Une de mes agences, avec son espace (son équipe s'y rattache) : la lecture passe par mes règles, puis la clé secrète.
async function agenceDeMoi(agenceId: string) {
  const { id: moi } = await utilisateur()
  if (!moi) return null
  const client = await lireClient(agenceId)
  if (!client || client.type !== 'agence') return null
  const agence = await lireAgenceEquipe(client.id)
  return agence && agence.gerant === moi ? agence : null
}

export async function inviterMembreRubis(_: EtatEquipe, formData: FormData): Promise<EtatEquipe> {
  const valeurs = { ...saisies(formData), client: formData.getAll('client').map(String).join(',') }
  if (!adminPret()) return { erreur: CLE, valeurs }
  const agence = await agenceDeMoi(String(formData.get('agence') ?? ''))
  if (!agence) return { erreur: 'Cette agence n’a pas encore d’espace : invite-la d’abord dans son espace.', valeurs }
  const saisie = saisieMembre(formData, 'tu')
  if ('erreur' in saisie) return { erreur: saisie.erreur, valeurs }
  const etat = await inviterMembre(agence, saisie, 'tu')
  if (etat.erreur) return { ...etat, valeurs }
  revalidatePath('/clients', 'layout')
  return etat
}

export async function renvoyerInvitationRubis(_: EtatEquipe, formData: FormData): Promise<EtatEquipe> {
  if (!adminPret()) return { erreur: CLE }
  const agence = await agenceDeMoi(String(formData.get('agence') ?? ''))
  if (!agence) return { erreur: SESSION }
  const etat = await renvoyerInvitation(agence, String(formData.get('membre') ?? ''), 'tu')
  if (!etat.erreur) revalidatePath('/clients', 'layout')
  return etat
}

export async function retirerMembreRubis(_: Etat, formData: FormData): Promise<Etat> {
  if (!adminPret()) return { erreur: CLE }
  const agence = await agenceDeMoi(String(formData.get('agence') ?? ''))
  if (!agence) return { erreur: SESSION }
  if (!(await retirerMembre(agence, String(formData.get('membre') ?? '')))) return { erreur: 'Ce membre n’a pas pu être retiré. Réessaie.' }
  revalidatePath('/clients', 'layout')
  redirect(`/clients/${agence.id}?onglet=espace`)
}

// Le project manager d'un client d'agence (vide : le propriétaire de l'agence). La base vérifie qu'il est de son équipe.
export async function confierClientRubis(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const client = await lireClient(String(formData.get('client_id') ?? ''))
  const membre = String(formData.get('pm') ?? '')
  if (!client?.agence_id || (membre && !estIdentifiant(membre))) return { erreur: 'Ce client est introuvable.' }
  const { error } = await supabase.from('clients').update({ pm_id: membre || null }).eq('id', client.id)
  if (error) return { erreur: 'Le project manager n’a pas pu être changé. Réessaie.' }
  revalidatePath('/clients', 'layout')
  redirect(`/clients/${client.agence_id}`)
}
