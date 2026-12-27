'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { ETATS_DEMANDE } from '@/lib/demandes-site'
import { estIdentifiant } from '@/lib/donnees'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

// Change le statut d'une demande du site.
export async function enregistrerStatutDemande(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis enregistre de nouveau.' }
  const id = String(formData.get('id') ?? '')
  const etat = ETATS_DEMANDE.find((e) => e.valeur === formData.get('etat'))?.valeur
  if (!estIdentifiant(id) || !etat) return { erreur: 'Cette demande est introuvable.' }
  const { data, error } = await supabase.from('demandes_site').update({ etat }).eq('id', id).select('id').maybeSingle()
  if (error || !data) return { erreur: 'Le statut n’a pas pu être enregistré. Réessaie.' }
  revalidatePath('/', 'layout')
  redirect('/demandes-site')
}
