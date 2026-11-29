'use server'

import { revalidatePath } from 'next/cache'
import { lireDecimal, lireEntier, lireMontant, saisies, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

// Enregistre « Mes informations » : une seule ligne, créée au premier enregistrement.
export async function enregistrerInfos(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis enregistre de nouveau.', valeurs }

  const date = texte(formData.get('carte_valide'), 10)
  const fiche = {
    user_id: moi,
    nom: texte(formData.get('nom'), 160),
    activite: texte(formData.get('activite'), 160),
    adresse: texte(formData.get('adresse'), 240),
    telephone: texte(formData.get('telephone'), 40),
    email: texte(formData.get('email'), 160),
    nif: texte(formData.get('nif'), 40),
    carte_numero: texte(formData.get('carte_numero'), 40),
    carte_valide: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
    banque: texte(formData.get('banque'), 120),
    rib: texte(formData.get('rib'), 40),
    ordre_cheque: texte(formData.get('ordre_cheque'), 160),
    timbre_1: lireDecimal(formData.get('timbre_1'), 1),
    timbre_2: lireDecimal(formData.get('timbre_2'), 1.5),
    timbre_3: lireDecimal(formData.get('timbre_3'), 2),
    prefixe_devis: texte(formData.get('prefixe_devis'), 20),
    prochain_devis: Math.max(1, lireEntier(formData.get('prochain_devis'), 1, 999999)),
    prefixe_facture: texte(formData.get('prefixe_facture'), 20),
    prochain_facture: Math.max(1, lireEntier(formData.get('prochain_facture'), 1, 999999)),
    mention_tva: texte(formData.get('mention_tva'), 240),
    validite_jours: lireEntier(formData.get('validite_jours'), 30, 365),
    acompte_pct: lireEntier(formData.get('acompte_pct'), 50, 100),
    delai_jours: lireEntier(formData.get('delai_jours'), 15, 365),
    alerte_jours: lireEntier(formData.get('alerte_jours'), 30, 365),
    ifu_taux: lireDecimal(formData.get('ifu_taux'), 0.5),
    ifu_minimum: lireMontant(formData.get('ifu_minimum')),
    casnos: lireMontant(formData.get('casnos')),
    plafond: lireMontant(formData.get('plafond')) || 5_000_000,
    updated_at: new Date().toISOString(),
  }

  const { error } = await supabase.from('profil').upsert(fiche, { onConflict: 'user_id' })
  if (error) return { erreur: 'Tes informations n’ont pas pu être enregistrées. Réessaie.', valeurs }

  revalidatePath('/mes-informations')
  revalidatePath('/fiscalite')
  return { ok: 'Informations enregistrées.', valeurs }
}
