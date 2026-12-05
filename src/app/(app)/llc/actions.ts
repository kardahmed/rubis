'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { lireEntier, saisies, texte } from '@/lib/format'
import { estDeviseLlc, estPaiementLlc } from '@/lib/llc'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const SESSION = 'Ta session a expiré. Reconnecte-toi, puis réessaie.'

// Les informations de la LLC : une seule ligne, créée au premier enregistrement.
export async function enregistrerLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const fiche = {
    user_id: moi,
    nom: texte(formData.get('nom'), 160),
    pays: texte(formData.get('pays'), 80),
    adresse: texte(formData.get('adresse'), 240),
    email: texte(formData.get('email'), 160),
    telephone: texte(formData.get('telephone'), 40),
    ein: texte(formData.get('ein'), 40),
    virement_usd: texte(formData.get('virement_usd'), 600),
    virement_eur: texte(formData.get('virement_eur'), 600),
    prefixe: texte(formData.get('prefixe'), 20),
    prochain: Math.max(1, lireEntier(formData.get('prochain'), 1, 999999)),
    updated_at: new Date().toISOString(),
  }
  if (!fiche.nom) return { erreur: 'Donne le nom de la LLC.', valeurs }
  if (!fiche.prefixe) return { erreur: 'Donne le début des numéros des factures (par exemple « INV 2026- »).', valeurs }
  const { error } = await supabase.from('llc').upsert(fiche, { onConflict: 'user_id' })
  if (error) return { erreur: 'Les informations de la LLC n’ont pas pu être enregistrées. Réessaie.', valeurs }
  revalidatePath('/llc', 'layout')
  return { ok: 'Informations de la LLC enregistrées.', valeurs }
}

// Un client de la LLC : son nom, son pays, sa devise et sa façon de payer par défaut.
function lireClient(formData: FormData) {
  const devise = String(formData.get('devise') ?? '')
  const paiement = String(formData.get('paiement') ?? '')
  return {
    nom: texte(formData.get('nom'), 160),
    pays: texte(formData.get('pays'), 80),
    adresse: texte(formData.get('adresse'), 240),
    email: texte(formData.get('email'), 160),
    numero_fiscal: texte(formData.get('numero_fiscal'), 60),
    devise: estDeviseLlc(devise) ? devise : null,
    paiement: estPaiementLlc(paiement) ? paiement : null,
  }
}

export async function creerClientLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const client = lireClient(formData)
  if (!client.nom) return { erreur: 'Donne le nom du client.', valeurs }
  if (!client.devise || !client.paiement) return { erreur: 'Choisis sa devise et sa façon de payer.', valeurs }
  const { error } = await supabase.from('llc_clients').insert(client)
  if (error) return { erreur: 'Le client n’a pas pu être enregistré. Réessaie.', valeurs }
  revalidatePath('/llc/clients')
  redirect('/llc/clients')
}

export async function modifierClientLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Ce client est introuvable.', valeurs }
  const client = lireClient(formData)
  if (!client.nom) return { erreur: 'Donne le nom du client.', valeurs }
  if (!client.devise || !client.paiement) return { erreur: 'Choisis sa devise et sa façon de payer.', valeurs }
  const { error } = await supabase.from('llc_clients').update(client).eq('id', id)
  if (error) return { erreur: 'Le client n’a pas pu être enregistré. Réessaie.', valeurs }
  revalidatePath('/llc/clients')
  redirect('/llc/clients')
}
