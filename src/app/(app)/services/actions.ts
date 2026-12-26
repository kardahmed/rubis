'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { lireMontant, saisies, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

// Lit la liste des éléments annuels envoyée par le formulaire et ne garde que les lignes nommées.
function lireElements(brut: FormDataEntryValue | null) {
  let liste: unknown = []
  try {
    liste = JSON.parse(String(brut ?? '[]'))
  } catch {
    liste = []
  }
  if (!Array.isArray(liste)) return []
  return liste
    .slice(0, 30)
    .map((e) => {
      const ligne = (e ?? {}) as Record<string, unknown>
      return {
        nom: texte(String(ligne.nom ?? ''), 120),
        prix_an: lireMontant(String(ligne.prix ?? '')),
        cout_an: lireMontant(String(ligne.cout ?? '')),
      }
    })
    .filter((e) => e.nom)
    .map((e, position) => ({ ...e, position }))
}

// Crée un service du catalogue, ou le met à jour, avec ses éléments annuels.
export async function enregistrerService(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis enregistre de nouveau.', valeurs }

  const fiche = {
    nom: texte(formData.get('nom'), 160),
    code: texte(formData.get('code'), 20).replace(/[^0-9-]/g, ''),
    description: texte(formData.get('description'), 300),
    // Pas de prix fixe au catalogue : il dépend du client et se met dans chaque devis (26/12/2026).
    facturation: formData.get('facturation') === 'mois' ? 'mois' : 'forfait',
  }
  if (!fiche.nom) return { erreur: 'Saisis le nom du service.', valeurs }
  if (!/^\d{6}-\d{2,3}$/.test(fiche.code)) return { erreur: 'Choisis l’activité du service : son code a la forme 020306-01.', valeurs }
  const elements = lireElements(formData.get('elements'))

  const echec = { erreur: 'Le service n’a pas pu être enregistré. Réessaie.', valeurs }
  let id = String(formData.get('id') ?? '')
  if (id) {
    if (!estIdentifiant(id)) return { erreur: 'Ce service est introuvable.', valeurs }
    const { error } = await supabase.from('services').update(fiche).eq('id', id)
    if (error) return echec
  } else {
    const { data, error } = await supabase.from('services').insert(fiche).select('id').single()
    if (error || !data) return echec
    id = data.id as string
  }

  // Les éléments annuels sont remplacés par la liste du formulaire.
  const { error: retrait } = await supabase.from('service_elements').delete().eq('service_id', id)
  if (retrait) return echec
  if (elements.length) {
    const { error } = await supabase.from('service_elements').insert(elements.map((e) => ({ ...e, service_id: id })))
    if (error) return echec
  }

  revalidatePath('/services')
  redirect('/services')
}
