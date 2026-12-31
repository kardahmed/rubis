'use server'

// Les abonnements de la LLC (demande d'Ahmad du 31/12/2026) : ajout, modification, suppression, et le renouvellement, qui crée
// une facture de la LLC en brouillon et avance l'échéance d'un an.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { ajouterJours, aujourdhui } from '@/lib/calculs'
import { estIdentifiant } from '@/lib/donnees'
import { lireCentimes, saisies, texte } from '@/lib/format'
import { estDeviseLlc } from '@/lib/llc'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const SESSION = 'Ta session a expiré. Reconnecte-toi, puis réessaie.'
const DATE = /^\d{4}-\d{2}-\d{2}$/

// Ouvert depuis la fiche d'un client (onglet Abonnements) : on y revient.
const retour = (depuis: FormDataEntryValue | null) => {
  const id = String(depuis ?? '')
  return estIdentifiant(id) ? `/llc/clients/${id}?onglet=abonnements` : '/llc/abonnements'
}

// Les éléments saisis ; une ligne sans nom ni montant est ignorée.
function lireElements(v: FormDataEntryValue | null) {
  let bruts: Record<string, unknown>[] = []
  try {
    const x = JSON.parse(String(v ?? '[]'))
    if (Array.isArray(x)) bruts = x.slice(0, 50)
  } catch {
    bruts = []
  }
  return bruts
    .map((e) => ({ nom: texte(String(e.nom ?? ''), 160), prix_an: lireCentimes(String(e.prix ?? '')), cout_an: lireCentimes(String(e.cout ?? '')) }))
    .filter((e) => e.nom || e.prix_an > 0 || e.cout_an > 0)
    .map((e, position) => ({ ...e, position }))
}

export async function enregistrerAbonnementLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const id = String(formData.get('id') ?? '')
  if (id && !estIdentifiant(id)) return { erreur: 'Cet abonnement est introuvable.', valeurs }
  const clientId = String(formData.get('client_id') ?? '')
  if (!estIdentifiant(clientId)) return { erreur: 'Choisis le client.', valeurs }
  const devise = String(formData.get('devise') ?? '')
  if (!estDeviseLlc(devise)) return { erreur: 'Choisis la devise.', valeurs }
  const echeance = String(formData.get('echeance') ?? '')
  if (!DATE.test(echeance)) return { erreur: 'Donne la prochaine échéance.', valeurs }
  const elements = lireElements(formData.get('elements'))
  if (!elements.length) return { erreur: 'Ajoute au moins un élément.', valeurs }
  if (elements.some((e) => !e.nom)) return { erreur: 'Chaque élément a besoin d’un nom.', valeurs }

  const fiche = { client_id: clientId, devise, echeance }
  let abonnementId = id
  if (id) {
    const { error } = await supabase.from('llc_abonnements').update(fiche).eq('id', id)
    if (error) return { erreur: 'L’abonnement n’a pas pu être enregistré. Réessaie.', valeurs }
    const { error: effaces } = await supabase.from('llc_abonnement_elements').delete().eq('abonnement_id', id)
    if (effaces) return { erreur: 'Les éléments n’ont pas pu être enregistrés. Réessaie.', valeurs }
  } else {
    const { data, error } = await supabase.from('llc_abonnements').insert(fiche).select('id').single()
    if (error || !data) return { erreur: 'L’abonnement n’a pas pu être enregistré. Réessaie.', valeurs }
    abonnementId = data.id as string
  }
  const { error } = await supabase.from('llc_abonnement_elements').insert(elements.map((e) => ({ ...e, abonnement_id: abonnementId })))
  if (error) return { erreur: 'Les éléments n’ont pas pu être enregistrés. Réessaie.', valeurs: { ...valeurs, id: abonnementId } }
  revalidatePath('/llc', 'layout')
  redirect(retour(formData.get('depuis')))
}

export async function supprimerAbonnementLlc(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const id = String(formData.get('id') ?? '')
  if (moi && estIdentifiant(id)) await supabase.from('llc_abonnements').delete().eq('id', id)
  revalidatePath('/llc', 'layout')
  redirect(retour(formData.get('depuis')))
}

// Refacturer : une facture en brouillon (datée du jour, à payer sous 15 jours), qu'il complète ou valide ensuite.
export async function refacturerAbonnementsLlc(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const ids = [...new Set(formData.getAll('ids').map(String))].filter(estIdentifiant)
  const page = retour(formData.get('depuis'))
  const avec = (erreur: string) => `${page}${page.includes('?') ? '&' : '?'}erreur=${erreur}`
  if (!moi || !ids.length) redirect(avec('selection'))
  const jour = aujourdhui()
  const { data, error } = await supabase.rpc('llc_facturer_abonnements', { p_ids: ids, p_date: jour, p_echeance: ajouterJours(jour, 15) })
  if (error || !data) redirect(avec(/client/.test(error?.message ?? '') ? 'clients' : /devise/.test(error?.message ?? '') ? 'devises' : 'facture'))
  revalidatePath('/llc', 'layout')
  redirect(`/llc/factures/${data as string}`)
}
