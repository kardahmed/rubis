'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estDate } from '@/lib/calculs'
import { estIdentifiant } from '@/lib/donnees'
import { lireCentimes, saisies, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

// Crée ou met à jour un de mes abonnements (outil, logiciel, nom de domaine…).
export async function enregistrerFrais(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis enregistre de nouveau.', valeurs }

  const date = String(formData.get('prochain_paiement') ?? '')
  const client = String(formData.get('client_id') ?? '')
  const fiche = {
    nom: texte(formData.get('nom'), 160),
    rythme: formData.get('rythme') === 'annuel' ? 'annuel' : 'mensuel',
    montant: lireCentimes(formData.get('montant')),
    devise: formData.get('devise') === 'USD' ? 'USD' : 'DZD',
    client_id: estIdentifiant(client) ? client : null,
    prochain_paiement: estDate(date) ? date : null,
  }
  if (!fiche.nom) return { erreur: 'Saisis le nom de l’abonnement.', valeurs }

  const id = String(formData.get('id') ?? '')
  if (id && !estIdentifiant(id)) return { erreur: 'Cet abonnement est introuvable.', valeurs }
  const { error } = id ? await supabase.from('frais').update(fiche).eq('id', id) : await supabase.from('frais').insert(fiche)
  if (error) return { erreur: 'L’abonnement n’a pas pu être enregistré. Réessaie.', valeurs }

  revalidatePath('/frais')
  revalidatePath('/abonnements')
  redirect('/frais')
}

export async function supprimerFrais(formData: FormData) {
  const id = String(formData.get('id') ?? '')
  const { supabase, id: moi } = await utilisateur()
  if (moi && estIdentifiant(id)) {
    await supabase.from('frais').delete().eq('id', id)
    revalidatePath('/frais')
  }
  redirect('/frais')
}

// Retire une dépense lue sur un relevé (classée par erreur, par exemple).
export async function supprimerDepense(formData: FormData) {
  const id = String(formData.get('id') ?? '')
  const { supabase, id: moi } = await utilisateur()
  if (moi && estIdentifiant(id)) {
    await supabase.from('depenses').delete().eq('id', id)
    revalidatePath('/frais')
  }
}
