'use server'

import type { AgenceLien } from '@/lib/acces-clients'
import { agenceDe, majAgence } from '@/lib/donnees-acces'
import { revalidatePath } from 'next/cache'
import { deposer, lireEnvoi, retirer } from '@/lib/fichiers'
import { lireDecimal, lireEntier, lireMontant, saisies, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

function lireActivites(brut: FormDataEntryValue | null) {
  if (typeof brut !== 'string' || !brut) return null
  try {
    const liste: unknown = JSON.parse(brut)
    if (!Array.isArray(liste)) return null
    return liste
      .slice(0, 20)
      .map((a) => {
        const x = (a ?? {}) as Record<string, unknown>
        return { nom: texte(String(x.nom ?? ''), 160), code: texte(String(x.code ?? ''), 12) }
      })
      .filter((a) => a.nom)
  } catch {
    return null
  }
}

// Enregistre « Mes informations » : une seule ligne, créée au premier enregistrement.
export async function enregistrerInfos(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis enregistre de nouveau.', valeurs }

  const date = texte(formData.get('carte_valide'), 10)
  // Les activités ne sont envoyées que si un scan de la carte vient de les relever.
  const activites = lireActivites(formData.get('activites'))
  const fiche = {
    user_id: moi,
    nom: texte(formData.get('nom'), 160),
    activite: texte(formData.get('activite'), 160),
    adresse: texte(formData.get('adresse'), 240),
    telephone: texte(formData.get('telephone'), 40),
    email: texte(formData.get('email'), 160),
    nif: texte(formData.get('nif'), 40),
    nin: texte(formData.get('nin'), 40),
    article_imposition: texte(formData.get('article_imposition'), 40),
    carte_numero: texte(formData.get('carte_numero'), 40),
    carte_valide: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
    banque: texte(formData.get('banque'), 120),
    rib: texte(formData.get('rib'), 40),
    ordre_cheque: texte(formData.get('ordre_cheque'), 160),
    prefixe_devis: texte(formData.get('prefixe_devis'), 20),
    prochain_devis: Math.max(1, lireEntier(formData.get('prochain_devis'), 1, 999999)),
    prefixe_facture: texte(formData.get('prefixe_facture'), 20),
    prochain_facture: Math.max(1, lireEntier(formData.get('prochain_facture'), 1, 999999)),
    mention_tva: texte(formData.get('mention_tva'), 240),
    validite_jours: lireEntier(formData.get('validite_jours'), 30, 365),
    acompte_pct: lireEntier(formData.get('acompte_pct'), 50, 100),
    delai_jours: lireEntier(formData.get('delai_jours'), 15, 365),
    alerte_jours: lireEntier(formData.get('alerte_jours'), 30, 365),
    alerte_budget_jours: Math.max(1, lireEntier(formData.get('alerte_budget_jours'), 7, 90)),
    ...(activites ? { activites } : {}),
    ifu_taux: lireDecimal(formData.get('ifu_taux'), 0.5),
    ifu_minimum: lireMontant(formData.get('ifu_minimum')),
    casnos: lireMontant(formData.get('casnos')),
    taux_dollar: lireDecimal(formData.get('taux_dollar'), 0, 100000) || null,
    taux_euro: lireDecimal(formData.get('taux_euro'), 0, 100000) || null,
    cout_dollar: lireDecimal(formData.get('cout_dollar'), 0, 100000) || null,
    frais_transaction: lireDecimal(formData.get('frais_transaction'), 0, 100),
    marge_refacturation: lireDecimal(formData.get('marge_refacturation'), 0, 1000),
    updated_at: new Date().toISOString(),
  }

  const { error } = await supabase.from('profil').upsert(fiche, { onConflict: 'user_id' })
  if (error) return { erreur: 'Tes informations n’ont pas pu être enregistrées. Réessaie.', valeurs }
  const { data: profil } = await supabase.from('profil').select('nom,telephone,email,partenaires').maybeSingle()
  if (profil) await majAgence(supabase, agenceDe(profil as AgenceLien))

  revalidatePath('/mes-informations')
  revalidatePath('/fiscalite')
  revalidatePath('/frais')
  revalidatePath('/abonnements')
  return { ok: 'Informations enregistrées.', valeurs }
}

// Logo : une image PNG (préparée dans le navigateur), reprise en tête des devis et des factures.
export async function enregistrerLogo(formData: FormData): Promise<{ erreur?: string; chemin?: string }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }
  const envoi = await lireEnvoi(formData.get('fichier'))
  if ('erreur' in envoi) return { erreur: envoi.erreur }
  if (envoi.format.type !== 'image/png') return { erreur: 'Le logo doit être une image JPEG, PNG ou WebP.' }

  const chemin = await deposer(supabase, moi, 'logo', envoi.octets, envoi.format)
  if (!chemin) return { erreur: 'Le logo n’a pas pu être enregistré. Réessaie.' }
  const { data: avant } = await supabase.from('profil').select('logo').maybeSingle()
  const { error } = await supabase.from('profil').upsert({ user_id: moi, logo: chemin }, { onConflict: 'user_id' })
  if (error) {
    await retirer(supabase, moi, chemin)
    return { erreur: 'Le logo n’a pas pu être enregistré. Réessaie.' }
  }
  await retirer(supabase, moi, (avant as { logo: string } | null)?.logo ?? '')
  return { chemin }
}

export async function retirerLogo(): Promise<{ erreur?: string }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }
  const { data: avant } = await supabase.from('profil').select('logo').maybeSingle()
  const { error } = await supabase.from('profil').update({ logo: '' }).eq('user_id', moi)
  if (error) return { erreur: 'Le logo n’a pas pu être retiré. Réessaie.' }
  await retirer(supabase, moi, (avant as { logo: string } | null)?.logo ?? '')
  return {}
}
