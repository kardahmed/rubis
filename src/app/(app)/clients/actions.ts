'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { saisies, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

// Crée un client, ou le met à jour quand le formulaire porte son identifiant.
export async function enregistrerClient(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis enregistre de nouveau.', valeurs }

  const fiche = {
    type: formData.get('type') === 'particulier' ? 'particulier' : 'pro',
    nom: texte(formData.get('nom'), 160),
    nif: texte(formData.get('nif'), 40),
    nis: texte(formData.get('nis'), 40),
    rc: texte(formData.get('rc'), 60),
    article_imposition: texte(formData.get('article_imposition'), 40),
    contact: texte(formData.get('contact'), 120),
    adresse: texte(formData.get('adresse'), 240),
    telephone: texte(formData.get('telephone'), 40),
    email: texte(formData.get('email'), 160),
    mode_paiement: (['cheque', 'virement', 'especes'] as const).find((m) => m === formData.get('mode_paiement')) ?? null,
  }
  if (!fiche.nom) return { erreur: 'Saisis le nom ou la raison sociale du client.', valeurs }

  const id = String(formData.get('id') ?? '')
  let cible = id
  if (id) {
    if (!estIdentifiant(id)) return { erreur: 'Ce client est introuvable.', valeurs }
    const { error } = await supabase.from('clients').update(fiche).eq('id', id)
    if (error) return { erreur: 'Le client n’a pas pu être enregistré. Réessaie.', valeurs }
  } else {
    const { data, error } = await supabase.from('clients').insert(fiche).select('id').single()
    if (error || !data) return { erreur: 'Le client n’a pas pu être enregistré. Réessaie.', valeurs }
    cible = data.id as string
  }

  // Le groupe se désigne par son nom : il est créé s'il n'existe pas, et un nom vide sort le client de son groupe.
  const { error: rangement } = await supabase.rpc('ranger_client', { p_client: cible, p_groupe: texte(formData.get('groupe'), 120) })
  if (rangement) return { erreur: 'Le client est enregistré, mais son groupe n’a pas pu l’être. Réessaie.', valeurs }

  // Toutes les pages sous /clients (liste, fiches, groupes) se mettent à jour.
  revalidatePath('/clients', 'layout')
  redirect(`/clients/${cible}`)
}

// Renomme un groupe de sociétés.
export async function renommerGroupe(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Ce groupe est introuvable.', valeurs }
  const nom = texte(formData.get('nom'), 120)
  if (!nom) return { erreur: 'Saisis le nom du groupe.', valeurs }
  const { error } = await supabase.from('groupes').update({ nom }).eq('id', id)
  if (error) return { erreur: error.code === '23505' ? 'Un autre groupe porte déjà ce nom.' : 'Le groupe n’a pas pu être renommé. Réessaie.', valeurs }
  // Toutes les pages sous /clients (liste, fiches, groupes) se mettent à jour.
  revalidatePath('/clients', 'layout')
  redirect(`/clients/groupe/${id}`)
}
