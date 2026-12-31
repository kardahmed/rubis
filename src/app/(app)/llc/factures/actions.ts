'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { listerProjets } from '@/lib/donnees-projets'
import { lireCentimes, saisies, texte } from '@/lib/format'
import { estDeviseLlc, estPaiementLlc, lireRemiseLlc } from '@/lib/llc'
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

// Enregistre une facture de la LLC en brouillon, et la valide si on l'a demandé (elle prend alors son numéro).
export async function enregistrerFactureLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const valider = formData.get('intention') === 'valider'
  const id = String(formData.get('id') ?? '')
  if (id && !estIdentifiant(id)) return { erreur: 'Cette facture est introuvable.', valeurs }

  const clientId = String(formData.get('client_id') ?? '')
  if (!estIdentifiant(clientId)) return { erreur: 'Choisis le client de la facture.', valeurs }
  const date = String(formData.get('date') ?? '')
  const echeance = String(formData.get('echeance') ?? '')
  if (!DATE.test(date) || !DATE.test(echeance)) return { erreur: 'Donne la date de la facture et son échéance.', valeurs }
  if (echeance < date) return { erreur: 'L’échéance ne peut pas être avant la date de la facture.', valeurs }
  const devise = String(formData.get('devise') ?? '')
  const paiement = String(formData.get('paiement') ?? '')
  if (!estDeviseLlc(devise) || !estPaiementLlc(paiement)) return { erreur: 'Choisis la devise et la façon de payer.', valeurs }
  const lien = texte(formData.get('lien_stripe'), 500)
  if (lien && !/^https:\/\/\S+$/.test(lien)) return { erreur: 'Le lien de paiement Stripe doit commencer par https://.', valeurs }

  const lignes = lireLignes(formData.get('lignes'))
  const remise = lireRemiseLlc(String(formData.get('remise') ?? ''))
  if (lignes.some((l) => !l.designation)) return { erreur: 'Chaque ligne a besoin d’une désignation.', valeurs }
  if (lignes.some((l) => l.quantite <= 0)) return { erreur: 'La quantité d’une ligne doit être plus grande que zéro.', valeurs }
  if (valider && !lignes.length) return { erreur: 'Ajoute au moins une ligne avant de valider.', valeurs }
  if (valider && paiement === 'stripe' && !lien) return { erreur: 'Colle le lien de paiement Stripe avant de valider : c’est avec lui que le client paie.', valeurs }

  // Le projet ne se choisit que s'il y en a plusieurs ; sinon, la facture va à l'agence.
  const projetId = String(formData.get('projet_id') ?? '')
  if (projetId && !(await listerProjets()).some((p) => p.id === projetId)) return { erreur: 'Ce projet est introuvable.', valeurs }

  const fiche = {
    client_id: clientId,
    date,
    echeance,
    devise,
    paiement,
    lien_stripe: paiement === 'stripe' ? lien : '',
    objet: texte(formData.get('objet'), 240),
    remise_type: remise.type,
    remise_valeur: remise.valeur,
    ...(projetId ? { projet_id: projetId } : {}),
  }

  let factureId = id
  if (id) {
    const { error } = await supabase.from('llc_factures').update(fiche).eq('id', id).eq('statut', 'brouillon')
    if (error) return { erreur: 'La facture n’a pas pu être enregistrée. Réessaie.', valeurs }
    const { error: effacees } = await supabase.from('llc_lignes').delete().eq('facture_id', id)
    if (effacees) return { erreur: 'Les lignes de la facture n’ont pas pu être enregistrées. Réessaie.', valeurs }
  } else {
    const { data, error } = await supabase.from('llc_factures').insert(fiche).select('id').single()
    if (error || !data) return { erreur: 'La facture n’a pas pu être enregistrée. Réessaie.', valeurs }
    factureId = data.id as string
  }
  // Dès ici, le brouillon existe : en cas d'erreur, l'éditeur le reprend au lieu d'en créer un autre.
  const garde = { ...valeurs, id: factureId }
  if (lignes.length) {
    const { error } = await supabase.from('llc_lignes').insert(lignes.map((l) => ({ ...l, facture_id: factureId })))
    if (error) return { erreur: 'Les lignes de la facture n’ont pas pu être enregistrées. Réessaie.', valeurs: garde }
  }
  if (valider) {
    const { error } = await supabase.rpc('llc_valider_facture', { p_id: factureId })
    if (error) {
      revalidatePath('/llc/factures')
      return { erreur: 'La facture est enregistrée en brouillon, mais elle n’a pas pu être validée. Réessaie.', valeurs: garde }
    }
  }
  revalidatePath('/llc/factures')
  revalidatePath('/llc/informations')
  redirect(`/llc/factures/${factureId}`)
}

// Supprime un brouillon (une facture validée ne se supprime plus).
export async function supprimerBrouillonLlc(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const id = String(formData.get('id') ?? '')
  if (moi && estIdentifiant(id)) await supabase.from('llc_factures').delete().eq('id', id).eq('statut', 'brouillon')
  // Un brouillon de renouvellement supprimé ramène ses abonnements d'un an en arrière : toute la LLC se relit.
  revalidatePath('/llc', 'layout')
  redirect('/llc/factures')
}

// Le projet d'une facture de la LLC, même validée : un repère pour lui, rien ne change sur la facture.
export async function changerProjetFactureLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const factureId = String(formData.get('facture_id') ?? '')
  if (!estIdentifiant(factureId)) return { erreur: 'Cette facture est introuvable.', valeurs }
  const projet = (await listerProjets()).find((p) => p.id === String(formData.get('projet_id') ?? ''))
  if (!projet) return { erreur: 'Choisis le projet.', valeurs }
  const { error } = await supabase.from('llc_factures').update({ projet_id: projet.id }).eq('id', factureId)
  if (error) return { erreur: 'Le projet n’a pas pu être changé. Réessaie.', valeurs }
  revalidatePath('/projets', 'layout')
  revalidatePath('/llc', 'layout')
  redirect(`/llc/factures/${factureId}`)
}
