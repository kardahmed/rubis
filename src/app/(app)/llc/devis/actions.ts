'use server'

// Les devis de la LLC (demande d'Ahmad du 31/12/2026) : un brouillon se modifie, s'envoie (il prend alors son numéro) ou se
// supprime ; envoyé, il est accepté ou refusé ; accepté, il devient une facture en brouillon avec les mêmes lignes.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { ajouterJours, aujourdhui } from '@/lib/calculs'
import { estIdentifiant } from '@/lib/donnees'
import { lireClientLlc, lireDevisLlc } from '@/lib/donnees-llc'
import { lireCentimes, saisies, texte } from '@/lib/format'
import { estDeviseLlc, lireRemiseLlc } from '@/lib/llc'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const SESSION = 'Ta session a expiré. Reconnecte-toi, puis réessaie.'
const DATE = /^\d{4}-\d{2}-\d{2}$/

// Les lignes saisies dans l'éditeur ; une ligne sans désignation ni prix est ignorée.
function lireLignes(v: FormDataEntryValue | null) {
  let brutes: Record<string, unknown>[] = []
  try {
    const x = JSON.parse(String(v ?? '[]'))
    if (Array.isArray(x)) brutes = x.slice(0, 100)
  } catch {
    brutes = []
  }
  return brutes
    .map((l) => ({
      designation: texte(String(l.designation ?? ''), 240),
      detail: texte(String(l.detail ?? ''), 240),
      quantite: lireCentimes(String(l.quantite ?? '')),
      prix: lireCentimes(String(l.prix ?? '')),
    }))
    .filter((l) => l.designation || l.prix > 0)
    .map((l, position) => ({ ...l, position }))
}

export async function enregistrerDevisLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const envoyer = formData.get('intention') === 'envoyer'
  const id = String(formData.get('id') ?? '')
  if (id && !estIdentifiant(id)) return { erreur: 'Ce devis est introuvable.', valeurs }

  const clientId = String(formData.get('client_id') ?? '')
  if (!estIdentifiant(clientId)) return { erreur: 'Choisis le client du devis.', valeurs }
  const date = String(formData.get('date') ?? '')
  const validite = String(formData.get('validite') ?? '')
  if (!DATE.test(date) || !DATE.test(validite)) return { erreur: 'Donne la date du devis et sa date de validité.', valeurs }
  if (validite < date) return { erreur: 'La validité ne peut pas finir avant la date du devis.', valeurs }
  const devise = String(formData.get('devise') ?? '')
  if (!estDeviseLlc(devise)) return { erreur: 'Choisis la devise.', valeurs }

  const lignes = lireLignes(formData.get('lignes'))
  const remise = lireRemiseLlc(String(formData.get('remise') ?? ''))
  if (lignes.some((l) => !l.designation)) return { erreur: 'Chaque ligne a besoin d’une désignation.', valeurs }
  if (lignes.some((l) => l.quantite <= 0)) return { erreur: 'La quantité d’une ligne doit être plus grande que zéro.', valeurs }
  if (envoyer && !lignes.length) return { erreur: 'Ajoute au moins une ligne avant d’envoyer.', valeurs }

  const fiche = { client_id: clientId, date, validite, devise, objet: texte(formData.get('objet'), 240), remise_type: remise.type, remise_valeur: remise.valeur }
  let devisId = id
  if (id) {
    const { error } = await supabase.from('llc_devis').update(fiche).eq('id', id).eq('statut', 'brouillon')
    if (error) return { erreur: 'Le devis n’a pas pu être enregistré. Réessaie.', valeurs }
    const { error: effacees } = await supabase.from('llc_devis_lignes').delete().eq('devis_id', id)
    if (effacees) return { erreur: 'Les lignes du devis n’ont pas pu être enregistrées. Réessaie.', valeurs }
  } else {
    const { data, error } = await supabase.from('llc_devis').insert(fiche).select('id').single()
    if (error || !data) return { erreur: 'Le devis n’a pas pu être enregistré. Réessaie.', valeurs }
    devisId = data.id as string
  }
  // Dès ici, le brouillon existe : en cas d'erreur, l'éditeur le reprend au lieu d'en créer un autre.
  const garde = { ...valeurs, id: devisId }
  if (lignes.length) {
    const { error } = await supabase.from('llc_devis_lignes').insert(lignes.map((l) => ({ ...l, devis_id: devisId })))
    if (error) return { erreur: 'Les lignes du devis n’ont pas pu être enregistrées. Réessaie.', valeurs: garde }
  }
  if (envoyer) {
    const { error } = await supabase.rpc('llc_envoyer_devis', { p_id: devisId })
    if (error) {
      revalidatePath('/llc/devis')
      return { erreur: 'Le devis est enregistré en brouillon, mais il n’a pas pu prendre son numéro. Réessaie.', valeurs: garde }
    }
  }
  revalidatePath('/llc', 'layout')
  redirect(`/llc/devis/${devisId}`)
}

export async function supprimerBrouillonDevisLlc(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const id = String(formData.get('id') ?? '')
  if (moi && estIdentifiant(id)) await supabase.from('llc_devis').delete().eq('id', id).eq('statut', 'brouillon')
  revalidatePath('/llc/devis')
  redirect('/llc/devis')
}

// Accepté ou refusé : la décision du client sur un devis envoyé (elle peut encore changer tant qu'il n'est pas facturé).
export async function deciderDevisLlc(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const id = String(formData.get('id') ?? '')
  const decision = String(formData.get('decision') ?? '')
  if (moi && estIdentifiant(id) && (decision === 'accepte' || decision === 'refuse')) {
    await supabase.from('llc_devis').update({ statut: decision }).eq('id', id).neq('statut', 'brouillon').is('facture_id', null)
  }
  revalidatePath('/llc', 'layout')
  redirect(`/llc/devis/${id}`)
}

// Le devis accepté devient une facture en brouillon : son client, sa devise, son objet, sa remise et ses lignes.
export async function facturerDevisLlc(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const devis = moi ? await lireDevisLlc(String(formData.get('id') ?? '')) : null
  if (!devis || devis.statut !== 'accepte') redirect('/llc/devis')
  if (devis.facture_id) redirect(`/llc/factures/${devis.facture_id}`)
  const client = await lireClientLlc(devis.client_id)
  const jour = aujourdhui()
  const { data, error } = await supabase
    .from('llc_factures')
    .insert({
      client_id: devis.client_id,
      date: jour,
      echeance: ajouterJours(jour, 15),
      devise: devis.devise,
      paiement: client?.paiement ?? 'stripe',
      objet: devis.objet,
      remise_type: devis.remise_type,
      remise_valeur: devis.remise_valeur,
    })
    .select('id')
    .single()
  if (error || !data) redirect(`/llc/devis/${devis.id}`)
  const factureId = data.id as string
  if (devis.lignes.length) await supabase.from('llc_lignes').insert(devis.lignes.map((l, position) => ({ ...l, position, facture_id: factureId })))
  await supabase.from('llc_devis').update({ facture_id: factureId }).eq('id', devis.id)
  revalidatePath('/llc', 'layout')
  redirect(`/llc/factures/${factureId}`)
}
