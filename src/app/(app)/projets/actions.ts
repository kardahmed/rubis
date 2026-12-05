'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { listerProjets } from '@/lib/donnees-projets'
import { saisies, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

// La page des projets d'où vient la fenêtre : on y revient (la LLC garde son menu).
const retour = (formData: FormData) => (formData.get('base') === '/llc/projets' ? '/llc/projets' : '/projets')

// Nouveau projet : son nom.
export async function creerProjet(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const nom = texte(formData.get('nom'), 80)
  if (!nom) return { erreur: 'Donne un nom au projet.', valeurs }
  if ((await listerProjets()).some((p) => p.nom.toLowerCase() === nom.toLowerCase())) return { erreur: 'Un projet porte déjà ce nom.', valeurs }
  const { data, error } = await supabase.from('projets').insert({ nom }).select('id').single()
  if (error || !data) return { erreur: 'Le projet n’a pas pu être créé. Réessaie.', valeurs }
  revalidatePath('/projets', 'layout')
  revalidatePath('/llc/projets', 'layout')
  redirect(`${retour(formData)}/${data.id}`)
}

// Renommer un projet, l'agence comprise.
export async function renommerProjet(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const id = String(formData.get('id') ?? '')
  const projets = await listerProjets()
  const projet = estIdentifiant(id) ? projets.find((p) => p.id === id) : undefined
  if (!projet) return { erreur: 'Ce projet est introuvable.', valeurs }
  const nom = texte(formData.get('nom'), 80)
  if (!nom) return { erreur: 'Donne un nom au projet.', valeurs }
  if (projets.some((p) => p.id !== projet.id && p.nom.toLowerCase() === nom.toLowerCase())) return { erreur: 'Un projet porte déjà ce nom.', valeurs }
  const { error } = await supabase.from('projets').update({ nom }).eq('id', projet.id)
  if (error) return { erreur: 'Le projet n’a pas pu être renommé. Réessaie.', valeurs }
  revalidatePath('/projets', 'layout')
  revalidatePath('/llc/projets', 'layout')
  redirect(`${retour(formData)}/${projet.id}`)
}

// Le projet d'une facture, même validée : c'est un repère pour lui, rien ne change sur la facture.
export async function changerProjetFacture(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const factureId = String(formData.get('facture_id') ?? '')
  if (!estIdentifiant(factureId)) return { erreur: 'Cette facture est introuvable.', valeurs }
  const projet = (await listerProjets()).find((p) => p.id === String(formData.get('projet_id') ?? ''))
  if (!projet) return { erreur: 'Choisis le projet.', valeurs }
  const { error } = await supabase.from('factures').update({ projet_id: projet.id }).eq('id', factureId)
  if (error) return { erreur: 'Le projet n’a pas pu être changé. Réessaie.', valeurs }
  revalidatePath('/projets', 'layout')
  revalidatePath(`/factures/${factureId}`)
  redirect(`/factures/${factureId}`)
}
