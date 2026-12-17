'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { ajouterJours, aujourdhui, estDate } from '@/lib/calculs'
import { estIdentifiant, lireProfil } from '@/lib/donnees'
import { listerProjets } from '@/lib/donnees-projets'
import { lireCentimes, lireDecimal, saisies, texte } from '@/lib/format'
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
// Ouvert depuis la fiche d'un client (onglet Abonnements) : on y revient ; sinon, la page Abonnements.
const retourDe = (formData: FormData) => {
  const depuis = String(formData.get('depuis') ?? '')
  return estIdentifiant(depuis) ? `/clients/${depuis}?onglet=abonnements` : '/abonnements'
}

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
  revalidatePath('/clients', 'layout')
  redirect(retourDe(formData))
}

export async function supprimerAbonnement(formData: FormData) {
  const id = String(formData.get('id') ?? '')
  const { supabase, id: moi } = await utilisateur()
  if (moi && estIdentifiant(id)) {
    await supabase.from('abonnements').delete().eq('id', id)
    revalidatePath('/abonnements')
    revalidatePath('/clients', 'layout')
  }
  redirect(retourDe(formData))
}

// Facture de renouvellement : une ligne par élément, puis l'échéance avance d'un an.
// Refacturer : une facture pour un client, au taux du dollar saisi pour cette facture.
// Ce taux devient la valeur proposée la prochaine fois.
export async function refacturer(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const ids = [...new Set(formData.getAll('ids').map(String).filter(estIdentifiant))]
  if (!ids.length) return { erreur: 'Aucun abonnement à refacturer.', valeurs }
  const taux = lireDecimal(formData.get('taux'), 0, 100000) || null
  // La marge de cette facture, en % (proposée : celle de « Mes informations ») ; vide = aucune marge.
  const marge = lireDecimal(formData.get('marge'), 0, 1000)
  // Les remises : une par élément, en pourcentage (jusqu'à 100 %) ou en dinars.
  let brutes: unknown = []
  try {
    brutes = JSON.parse(String(formData.get('remises') ?? '[]'))
  } catch {
    brutes = []
  }
  const remises = (Array.isArray(brutes) ? brutes.slice(0, 200) : []).flatMap((r) => {
    const o = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>
    const id = String(o.id ?? '')
    const n = Number(o.n)
    const valeur = Number(o.valeur)
    if (!ids.includes(id) || !Number.isInteger(n) || n < 1 || n > 1000 || !Number.isFinite(valeur) || valeur <= 0) return []
    if (o.type === 'pct') return [{ id, n, type: 'pct', valeur: Math.min(valeur, 100) }]
    if (o.type === 'da') return [{ id, n, type: 'da', valeur: Math.min(Math.round(valeur), 2_000_000_000) }]
    return []
  })

  const profil = await lireProfil()
  const jour = aujourdhui()
  const { data, error } = await supabase.rpc('facturer_abonnements', {
    p_ids: ids,
    p_date: jour,
    p_echeance: ajouterJours(jour, profil.delai_jours),
    p_mention: profil.mention_tva,
    p_taux: taux,
    p_remises: remises,
    p_marge: marge,
  })
  if (error?.message.includes('taux du dollar')) return { erreur: 'Saisis le taux du dollar de cette facture.', valeurs }
  if (error?.message.includes('seul client')) return { erreur: 'Une facture ne porte qu’un seul client.', valeurs }
  if (error || !data) return { erreur: 'La facture n’a pas pu être créée. Réessaie.', valeurs }
  if (taux) await supabase.from('profil').update({ taux_dollar: taux }).eq('user_id', moi)
  // Le mode de paiement choisi pour cette facture.
  const mode = (['virement', 'cheque', 'especes'] as const).find((m) => m === formData.get('mode_paiement'))
  // Le projet choisi (l'agence d'office) : ses paiements y vont.
  const projet = (await listerProjets()).find((p) => p.id === String(formData.get('projet_id') ?? ''))
  if (mode || projet) await supabase.from('factures').update({ ...(mode ? { mode_paiement: mode } : {}), ...(projet ? { projet_id: projet.id } : {}) }).eq('id', data as string)
  revalidatePath('/abonnements')
  revalidatePath('/factures')
  revalidatePath('/tableau-de-bord')
  revalidatePath('/frais')
  redirect(`/factures/${data as string}`)
}
