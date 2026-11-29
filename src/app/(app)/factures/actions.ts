'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { calculerLigne, estDate, timbre, totaux, type Taux } from '@/lib/calculs'
import { estIdentifiant, lireFacture, lirePaiement, lireProfil } from '@/lib/donnees'
import { estAMoi, retirer } from '@/lib/fichiers'
import { lireMontant, saisies, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat, ModePaiement } from '@/lib/types'

type Saisie = {
  client_id?: string
  devis_id?: string
  date?: string
  echeance?: string
  objet?: string
  mention_tva?: string
  lignes?: { service_id?: string | null; designation?: string; description?: string; quantite?: string; unite?: string; prix?: string; remise?: string }[]
}

// Crée une facture : elle prend son numéro et ne se modifie plus ensuite.
export async function creerFacture(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }

  let saisie: Saisie
  try {
    saisie = JSON.parse(String(formData.get('donnees') ?? '')) as Saisie
  } catch {
    return { erreur: 'La facture n’a pas pu être lue. Recharge la page et réessaie.' }
  }
  const clientId = String(saisie.client_id ?? '')
  if (!estIdentifiant(clientId)) return { erreur: 'Choisis le client de la facture.' }
  const date = String(saisie.date ?? '')
  const echeance = String(saisie.echeance ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date de la facture.' }
  if (!estDate(echeance) || echeance < date) return { erreur: 'Saisis une échéance, le jour de la facture ou après.' }
  const devisId = String(saisie.devis_id ?? '')

  const lignes = (Array.isArray(saisie.lignes) ? saisie.lignes : [])
    .slice(0, 50)
    .map((l) =>
      calculerLigne({
        service_id: l.service_id && estIdentifiant(l.service_id) ? l.service_id : null,
        designation: String(l.designation ?? ''),
        description: String(l.description ?? ''),
        quantite: String(l.quantite ?? '1'),
        unite: l.unite === 'mois' ? 'mois' : '',
        prix: String(l.prix ?? ''),
        remise: String(l.remise ?? ''),
      }),
    )
    .filter((l) => l.designation)
  if (!lignes.length) return { erreur: 'Ajoute au moins un service à la facture.' }
  if (totaux(lignes).total <= 0) return { erreur: 'Le total de la facture doit dépasser 0 DA.' }

  const { data: id, error } = await supabase.rpc('creer_facture', {
    p_facture: {
      client_id: clientId,
      devis_id: estIdentifiant(devisId) ? devisId : '',
      date,
      echeance,
      objet: texte(String(saisie.objet ?? ''), 160) || lignes[0].designation,
      mention_tva: texte(String(saisie.mention_tva ?? ''), 240),
    },
    p_lignes: lignes.map((l, position) => ({ ...l, position })),
  })
  if (error || !id) return { erreur: 'La facture n’a pas pu être créée. Réessaie.' }

  revalidatePath('/factures')
  revalidatePath('/devis')
  redirect(`/factures/${id as string}`)
}

const MODES: ModePaiement[] = ['virement', 'cheque', 'especes']

// Enregistre un paiement reçu. En espèces, le droit de timbre est calculé avec le barème de « Mes informations ».
export async function enregistrerPaiement(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }

  const factureId = String(formData.get('facture_id') ?? '')
  const facture = await lireFacture(factureId)
  if (!facture) return { erreur: 'Cette facture est introuvable.', valeurs }

  const mode = String(formData.get('mode') ?? '') as ModePaiement
  if (!MODES.includes(mode)) return { erreur: 'Choisis le mode de paiement.', valeurs }
  const montant = lireMontant(formData.get('montant'))
  if (montant <= 0) return { erreur: 'Saisis le montant reçu.', valeurs }
  if (montant > facture.reste) return { erreur: 'Le montant dépasse le reste à payer de la facture.', valeurs }
  const date = String(formData.get('date') ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date du paiement.', valeurs }

  const profil = await lireProfil()
  const bareme: Taux = [Number(profil.timbre_1), Number(profil.timbre_2), Number(profil.timbre_3)]
  const solde = montant === facture.reste
  const libelle = solde ? (facture.paye > 0 ? 'Solde' : 'Paiement') : facture.paye > 0 ? 'Paiement partiel' : 'Acompte'
  const justificatif = texte(formData.get('justificatif'), 300)

  const { error } = await supabase.from('paiements').insert({
    facture_id: facture.id,
    date,
    libelle,
    mode,
    montant,
    timbre: mode === 'especes' ? timbre(montant, bareme) : 0,
    cheque_numero: mode === 'cheque' ? texte(formData.get('cheque_numero'), 40) : '',
    cheque_banque: mode === 'cheque' ? texte(formData.get('cheque_banque'), 120) : '',
    cheque_date: mode === 'cheque' ? date : null,
    // Seuls les fichiers rangés dans le dossier de la personne connectée sont acceptés.
    justificatif: justificatif.startsWith(`${moi}/`) ? justificatif : '',
  })
  if (error) return { erreur: 'Le paiement n’a pas pu être enregistré. Réessaie.', valeurs }

  revalidatePath('/factures')
  revalidatePath(`/factures/${facture.id}`)
  redirect(`/factures/${facture.id}`)
}

// Joint ou remplace l'image d'un paiement déjà enregistré : chèque, reçu signé ou avis de virement.
export async function joindreJustificatif(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }
  const paiement = await lirePaiement(String(formData.get('id') ?? ''))
  if (!paiement) return { erreur: 'Ce paiement est introuvable.' }
  const chemin = texte(formData.get('justificatif'), 300)
  if (!chemin || !estAMoi(chemin, moi)) return { erreur: 'Scanne d’abord le document à joindre.' }

  const { error } = await supabase.from('paiements').update({ justificatif: chemin }).eq('id', paiement.id)
  if (error) return { erreur: 'L’image n’a pas pu être jointe. Réessaie.' }
  if (paiement.justificatif && paiement.justificatif !== chemin) await retirer(supabase, moi, paiement.justificatif)

  revalidatePath(`/factures/${paiement.facture_id}`)
  revalidatePath('/fiscalite')
  redirect(formData.get('retour') === 'fiscalite' ? '/fiscalite' : `/factures/${paiement.facture_id}`)
}
