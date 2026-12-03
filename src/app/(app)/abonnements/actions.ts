'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { ajouterJours, aujourdhui, estDate, joursEntre } from '@/lib/calculs'
import { estIdentifiant, lireProfil, listerAbonnements } from '@/lib/donnees'
import { lireCentimes, saisies, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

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
      const frais = String(ligne.frais_id ?? '')
      const prix = String(ligne.prix ?? '').trim()
      return {
        nom: texte(String(ligne.nom ?? ''), 120),
        frais_id: estIdentifiant(frais) ? frais : null,
        devise: ligne.devise === 'USD' ? 'USD' : 'DZD',
        // Prix vide : calculé (achat + frais de transaction + marge).
        prix_an: prix ? lireCentimes(prix) : null,
        cout_an: lireCentimes(String(ligne.cout ?? '')),
      }
    })
    .filter((e) => e.nom)
    .map((e, position) => ({ ...e, position }))
}

// Crée ou met à jour l'abonnement annuel d'un client, avec ses éléments.
export async function enregistrerAbonnement(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis enregistre de nouveau.', valeurs }

  const clientId = String(formData.get('client_id') ?? '')
  if (!estIdentifiant(clientId)) return { erreur: 'Choisis le client.', valeurs }
  const echeance = String(formData.get('echeance') ?? '')
  if (!estDate(echeance)) return { erreur: 'Saisis la prochaine échéance.', valeurs }
  const elements = lireElements(formData.get('elements'))
  if (!elements.length) return { erreur: 'Ajoute au moins un élément annuel.', valeurs }

  const echec = { erreur: 'L’abonnement n’a pas pu être enregistré. Réessaie.', valeurs }
  let id = String(formData.get('id') ?? '')
  if (id) {
    if (!estIdentifiant(id)) return { erreur: 'Cet abonnement est introuvable.', valeurs }
    const { error } = await supabase.from('abonnements').update({ client_id: clientId, echeance }).eq('id', id)
    if (error) return echec
  } else {
    const { data, error } = await supabase.from('abonnements').insert({ client_id: clientId, echeance }).select('id').single()
    if (error || !data) return echec
    id = data.id as string
  }
  const { error: retrait } = await supabase.from('abonnement_elements').delete().eq('abonnement_id', id)
  if (retrait) return echec
  const { error } = await supabase.from('abonnement_elements').insert(elements.map((e) => ({ ...e, abonnement_id: id })))
  if (error) return echec

  revalidatePath('/abonnements')
  redirect('/abonnements')
}

export async function supprimerAbonnement(formData: FormData) {
  const id = String(formData.get('id') ?? '')
  const { supabase, id: moi } = await utilisateur()
  if (moi && estIdentifiant(id)) {
    await supabase.from('abonnements').delete().eq('id', id)
    revalidatePath('/abonnements')
  }
  redirect('/abonnements')
}

// Facture de renouvellement : une ligne par élément, puis l'échéance avance d'un an.
// Refacturer : un abonnement (id), tout ce qui arrive à échéance chez un client (client),
// ou les abonnements cochés (ids). Une seule facture, pour un seul client.
export async function facturerAbonnement(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/abonnements')
  const un = String(formData.get('id') ?? '')
  const client = String(formData.get('client') ?? '')
  const profil = await lireProfil()
  const jour = aujourdhui()

  let ids: string[]
  if (estIdentifiant(un)) ids = [un]
  else if (estIdentifiant(client)) {
    const abonnements = await listerAbonnements()
    ids = abonnements.filter((a) => a.client_id === client && joursEntre(jour, a.echeance) <= profil.alerte_jours).map((a) => a.id)
  } else ids = [...new Set(formData.getAll('ids').map(String).filter(estIdentifiant))]
  if (!ids.length) redirect('/abonnements?erreur=selection')

  const { data, error } = await supabase.rpc('facturer_abonnements', {
    p_ids: ids,
    p_date: jour,
    p_echeance: ajouterJours(jour, profil.delai_jours),
    p_mention: profil.mention_tva,
  })
  revalidatePath('/abonnements')
  revalidatePath('/factures')
  revalidatePath('/tableau-de-bord')
  if (error?.message.includes('taux du dollar')) redirect('/abonnements?erreur=taux')
  if (error?.message.includes('seul client')) redirect('/abonnements?erreur=clients')
  if (error || !data) redirect('/abonnements?erreur=facture')
  redirect(`/factures/${data as string}`)
}
