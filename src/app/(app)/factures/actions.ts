'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { aujourdhui, calculerLigne, estDate, lignesActivites, lireRemise, montantRemiseGlobale, timbre, totaux, type Taux } from '@/lib/calculs'
import { bloquants } from '@/lib/controles'
import { estIdentifiant, lireClient, lireDevis, lireFacture, lirePaiement, lireProfil, societesDuGroupe } from '@/lib/donnees'
import { listerProjets } from '@/lib/donnees-projets'
import { compteEspeces, listerComptes } from '@/lib/donnees-tresorerie'
import { estAMoi, retirer } from '@/lib/fichiers'
import { da, lireMontant, saisies, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat, ModePaiement } from '@/lib/types'

type LigneSaisie = { service_id?: string | null; designation?: string; description?: string; quantite?: string; unite?: string; prix?: string; remise?: string }

type Saisie = {
  client_id?: string
  date?: string
  echeance?: string
  objet?: string
  mention_tva?: string
  mode_paiement?: string
  projet_id?: string
  // Remise sur le total, saisie comme celle d'une ligne (« 454 » ou « 10 % »).
  remise_globale?: string
  lignes?: LigneSaisie[]
}

// Enregistre un brouillon de facture et, si c'est demandé, le valide.
// Un brouillon n'a pas de numéro et se modifie librement. Validée, la facture prend son numéro et ne change plus.
export async function enregistrerFacture(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }

  const id = String(formData.get('id') ?? '')
  const intention = String(formData.get('intention') ?? 'enregistrer')
  if (id && !estIdentifiant(id)) return { erreur: 'Cette facture est introuvable.' }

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

  // Une facture issue d'un devis garde les lignes et les prix du devis : seuls les textes changent.
  const existante = id ? await lireFacture(id) : null
  const saisies_ = (Array.isArray(saisie.lignes) ? saisie.lignes : [])
  const lignes = (existante?.devis_id
    ? existante.lignes.map((l, i) => ({
        service_id: l.service_id,
        designation: String(saisies_[i]?.designation ?? l.designation) || l.designation,
        description: String(saisies_[i]?.description ?? l.description),
        quantite: String(l.quantite),
        unite: l.unite,
        prix: String(l.prix_unitaire),
        remise: l.remise_type === 'pct' ? `${l.remise_valeur} %` : l.remise_type === 'da' ? String(l.remise_valeur) : '',
      }))
    : saisies_
  )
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
  if (!lignes.length) return { erreur: 'Ajoute au moins une ligne à la facture.' }
  const remise = lireRemise(String(saisie.remise_globale ?? ''))
  const sousTotal = totaux(lignes).total
  if (sousTotal - montantRemiseGlobale(sousTotal, remise.type, remise.valeur) <= 0) return { erreur: 'Le total de la facture doit dépasser 0 DA.' }

  const { data: enregistre, error } = await supabase.rpc('enregistrer_facture', {
    p_id: id || null,
    p_facture: {
      client_id: clientId,
      date,
      echeance,
      objet: texte(String(saisie.objet ?? ''), 160) || lignes[0].designation,
      mention_tva: texte(String(saisie.mention_tva ?? ''), 240),
    },
    p_lignes: lignes.map((l, position) => ({ ...l, position })),
  })
  if (error || !enregistre) return { erreur: 'Le brouillon n’a pas pu être enregistré. Réessaie.' }
  const factureId = enregistre as string
  // Le mode de paiement et le projet de cette facture, choisis dans l'éditeur, tant qu'elle est en brouillon.
  const modePaiement = MODES.find((m) => m === saisie.mode_paiement) ?? null
  const projet = saisie.projet_id ? (await listerProjets()).find((p) => p.id === saisie.projet_id) : undefined
  await supabase
    .from('factures')
    .update({ mode_paiement: modePaiement, ...(projet ? { projet_id: projet.id } : {}) })
    .eq('id', factureId)
    .eq('statut', 'brouillon')
  // La remise sur le total, avant toute validation. Une facture issue d'un devis n'en a pas : celle du devis s'y applique.
  const { error: erreurRemise } = await supabase
    .from('factures')
    .update({ remise_type: remise.type, remise_valeur: remise.valeur })
    .eq('id', factureId)
    .eq('statut', 'brouillon')
    .is('devis_id', null)
  if (erreurRemise) {
    if (!id) redirect(`/factures/${factureId}`)
    revalidatePath(`/factures/${factureId}`)
    return { erreur: 'Le brouillon est enregistré, mais pas sa remise sur le total. Enregistre de nouveau.' }
  }

  revalidatePath('/factures')
  revalidatePath('/devis')
  if (intention === 'valider') {
    // Ce qui doit figurer sur toute facture : sans cela, elle reste en brouillon.
    const [profil, client] = await Promise.all([lireProfil(), lireClient(clientId)])
    const manque = bloquants(profil, client ?? undefined)
    if (manque.length) {
      if (!id) redirect(`/factures/${factureId}`)
      revalidatePath(`/factures/${factureId}`)
      return { erreur: `Le brouillon est enregistré, mais il ne peut pas être validé : ${manque.map((c) => c.titre.charAt(0).toLowerCase() + c.titre.slice(1)).join(', ')}.` }
    }
    const { error: refus } = await supabase.rpc('valider_facture', { p_id: factureId })
    if (refus) {
      if (!id) redirect(`/factures/${factureId}`)
      revalidatePath(`/factures/${factureId}`)
      return { erreur: 'Le brouillon est enregistré, mais il n’a pas pu être validé. Réessaie.' }
    }
    redirect(`/factures/${factureId}`)
  }
  if (!id) redirect(`/factures/${factureId}`)
  revalidatePath(`/factures/${factureId}`)
  return { ok: 'Brouillon enregistré.' }
}

// Supprime un brouillon. S'il venait d'un devis, on y retourne : le montant redevient à facturer.
export async function supprimerBrouillon(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const facture = await lireFacture(String(formData.get('id') ?? ''))
  if (!facture) redirect('/factures')
  if (facture.statut !== 'brouillon') redirect(`/factures/${facture.id}`)
  const { error } = await supabase.rpc('supprimer_brouillon', { p_id: facture.id })
  if (error) throw new Error('Le brouillon n’a pas pu être supprimé.')
  revalidatePath('/factures')
  revalidatePath('/devis')
  redirect(facture.devis_id ? `/devis/${facture.devis_id}` : '/factures')
}

// Facture un devis accepté et émet les factures d'un coup (demandé le 09/12/2026) : une facture par tranche,
// avec pour lignes les activités de la carte d'auto-entrepreneur, sans le détail du devis. Pas de brouillon :
// chaque facture prend son numéro tout de suite. Pour la changer ensuite : « Corriger » (avoir + nouvelle facture).
export async function facturerDevis(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }

  const [devis, profil] = await Promise.all([lireDevis(String(formData.get('devis_id') ?? '')), lireProfil()])
  if (!devis) return { erreur: 'Ce devis est introuvable.', valeurs }
  if (devis.statut !== 'accepte') return { erreur: 'Seul un devis accepté se facture.', valeurs }
  // Ce qui reste à facturer : le devis, moins ce qui est déjà facturé.
  const reste = devis.total - (devis.montant_facture ?? 0)
  // Déjà facturé (par exemple depuis un autre onglet) : retour au devis, qui montre sa facture.
  if (reste <= 0) redirect(`/devis/${devis.id}`)

  // Les factures saisies : la société du groupe, le montant et les activités de chacune.
  const societes = await societesDuGroupe(devis.client_id)
  type Part = { client_id: string; montant: number; lignes: { nom: string; code: string; montant: number }[] }
  let parts: Part[]
  try {
    const lus: unknown = JSON.parse(String(formData.get('factures') ?? ''))
    parts = (Array.isArray(lus) ? lus : []).map((x) => {
      const f = x as { client_id?: string; montant?: unknown; activites?: unknown }
      const acts = Array.isArray(f.activites) ? f.activites : []
      return {
        client_id: String(f.client_id ?? ''),
        montant: lireMontant(String(f.montant ?? '')),
        // Seules les activités de la carte comptent : un code envoyé qui n'y est pas est écarté.
        lignes: acts
          .map((a) => {
            const lu = a as { code?: string; montant?: unknown }
            const carte = profil.activites.find((c) => c.code === String(lu.code ?? ''))
            return carte ? { ...carte, montant: lireMontant(String(lu.montant ?? '')) } : null
          })
          .filter((a): a is { nom: string; code: string; montant: number } => Boolean(a && a.montant > 0)),
      }
    })
  } catch {
    return { erreur: 'Les factures n’ont pas pu être lues. Recharge la page et réessaie.', valeurs }
  }
  if (parts.length < 1 || parts.length > 30) return { erreur: 'Prépare de 1 à 30 factures.', valeurs }
  if (parts.some((p) => p.montant <= 0)) return { erreur: 'Chaque facture doit dépasser 0 DA.', valeurs }
  if (parts.some((p) => !societes.some((c) => c.id === p.client_id))) return { erreur: 'Choisis une société du groupe du client pour chaque facture.', valeurs }
  const somme = parts.reduce((a, p) => a + p.montant, 0)
  if (somme !== reste) return { erreur: `Les factures font ${da(somme)}, il reste ${da(reste)} à facturer. Corrige les montants.`, valeurs }
  const fausse = parts.findIndex((p) => !p.lignes.length || p.lignes.reduce((a, l) => a + l.montant, 0) !== p.montant)
  if (fausse >= 0) return { erreur: `Facture ${fausse + 1} : les activités doivent faire ${da(parts[fausse].montant)}. Coche au moins une activité et corrige les montants.`, valeurs }
  const parTranche = parts.map((p) => lignesActivites(p.lignes, [p.montant])?.[0] ?? [])
  const montants = parts.map((p) => p.montant)
  const choisies = parts.flatMap((p) => p.lignes)

  const date = String(formData.get('date') ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date de la facture.', valeurs }
  const echeance = String(formData.get('echeance') ?? '')
  if (!estDate(echeance)) return { erreur: 'Saisis l’échéance de la facture.', valeurs }
  if (echeance < date) return { erreur: 'L’échéance ne peut pas précéder la date de la facture.', valeurs }
  const mode = MODES.find((m) => m === formData.get('mode_paiement')) ?? null

  // Ce qui doit figurer sur toute facture : sans cela, rien n'est émis.
  for (const p of parts) {
    const manque = bloquants(profil, societes.find((c) => c.id === p.client_id))
    if (manque.length) return { erreur: `La facture ne peut pas être émise : ${manque.map((c) => c.titre.charAt(0).toLowerCase() + c.titre.slice(1)).join(', ')}.`, valeurs }
  }

  const objet = [...new Set(choisies.map((c) => c.nom))].join(', ').slice(0, 160)
  const { error } = await supabase.rpc('facturer_devis', {
    p_id: devis.id,
    p_factures: parTranche.map((lignes, k) => ({
      client_id: parts[k].client_id,
      date,
      echeance,
      objet,
      mention_tva: devis.mention_tva || profil.mention_tva,
      lignes: lignes.map((l, position) => ({ ...l, position })),
    })),
  })
  if (error) return { erreur: 'La facture n’a pas pu être créée. Réessaie.', valeurs }

  // Les factures qui viennent d'être créées : les dernières tranches du devis, dans l'ordre.
  const { data: creees } = await supabase
    .from('factures')
    .select('id,tranche')
    .eq('devis_id', devis.id)
    .eq('statut', 'brouillon')
    .order('tranche', { ascending: false })
    .limit(montants.length)
  const ids = (creees ?? []).sort((a, b) => (a.tranche ?? 0) - (b.tranche ?? 0)).map((f) => f.id as string)
  if (mode && ids.length) await supabase.from('factures').update({ mode_paiement: mode }).in('id', ids).eq('statut', 'brouillon')
  for (const fid of ids) {
    const { error: refus } = await supabase.rpc('valider_facture', { p_id: fid })
    if (refus) {
      revalidatePath('/factures')
      revalidatePath(`/devis/${devis.id}`)
      return { erreur: 'La facture est créée mais n’a pas pu être émise. Ouvre-la depuis le devis pour la valider.', valeurs }
    }
  }

  revalidatePath('/factures')
  revalidatePath('/devis')
  revalidatePath(`/devis/${devis.id}`)
  redirect(ids.length === 1 ? `/factures/${ids[0]}` : `/devis/${devis.id}`)
}

const MODES: ModePaiement[] = ['virement', 'cheque', 'especes']

// Enregistre un paiement reçu. En espèces, le droit de timbre est calculé avec le barème de « Mes informations ».
export async function enregistrerPaiement(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }

  const factureId = String(formData.get('facture_id') ?? '')
  const [facture, profil] = await Promise.all([lireFacture(factureId), lireProfil()])
  if (!facture) return { erreur: 'Cette facture est introuvable.', valeurs }
  if (facture.statut !== 'validee') return { erreur: 'Valide d’abord la facture : un brouillon ne reçoit pas de paiement.', valeurs }

  const mode = String(formData.get('mode') ?? '') as ModePaiement
  if (!MODES.includes(mode)) return { erreur: 'Choisis le mode de paiement.', valeurs }
  const montant = lireMontant(formData.get('montant'))
  if (montant <= 0) return { erreur: 'Saisis le montant reçu.', valeurs }
  if (montant > facture.reste) return { erreur: 'Le montant dépasse le reste à payer de la facture.', valeurs }
  const date = String(formData.get('date') ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date du paiement.', valeurs }

  const bareme: Taux = [Number(profil.timbre_1), Number(profil.timbre_2), Number(profil.timbre_3)]
  const solde = montant === facture.reste
  const libelle = solde ? (facture.paye > 0 ? 'Solde' : 'Paiement') : facture.paye > 0 ? 'Paiement partiel' : 'Acompte'
  const justificatif = texte(formData.get('justificatif'), 300)
  // Trésorerie : un virement arrive sur le compte choisi, un paiement en espèces dans « Espèces en main ».
  // Un chèque reçoit son compte au dépôt.
  let compteId: string | null = null
  if (mode === 'especes') compteId = await compteEspeces()
  if (mode === 'virement') {
    const choisi = String(formData.get('compte_id') ?? '')
    if (choisi) {
      const compte = (await listerComptes()).find((c) => c.id === choisi && c.genre === 'banque' && c.devise === 'DZD')
      if (!compte) return { erreur: 'Choisis le compte où arrive le virement.', valeurs }
      compteId = compte.id
    }
  }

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
    cheque_statut: mode === 'cheque' ? 'recu' : null,
    // Seuls les fichiers rangés dans le dossier de la personne connectée sont acceptés.
    justificatif: justificatif.startsWith(`${moi}/`) ? justificatif : '',
    compte_id: compteId,
  })
  if (error) return { erreur: 'Le paiement n’a pas pu être enregistré. Réessaie.', valeurs }

  revalidatePath('/factures')
  revalidatePath(`/factures/${facture.id}`)
  revalidatePath('/tresorerie', 'layout')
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

// Crée un avoir sur une facture validée : il prend le prochain numéro de la série et ne change plus.
export async function creerAvoir(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }

  const facture = await lireFacture(String(formData.get('facture_id') ?? ''))
  if (!facture) return { erreur: 'Cette facture est introuvable.', valeurs }
  if (facture.statut !== 'validee') return { erreur: 'Un avoir se fait sur une facture validée.', valeurs }
  if (facture.reste <= 0) return { erreur: 'Il ne reste rien à payer sur cette facture.', valeurs }

  const date = String(formData.get('date') ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date de l’avoir.', valeurs }
  const montant = formData.get('portee') === 'partie' ? lireMontant(formData.get('montant')) : facture.reste
  if (montant <= 0) return { erreur: 'Saisis le montant de l’avoir.', valeurs }
  if (montant > facture.reste) return { erreur: `L’avoir ne peut pas dépasser le reste à payer, ${da(facture.reste)}.`, valeurs }

  const { error } = await supabase.rpc('creer_avoir', {
    p_facture: facture.id,
    p_date: date,
    p_montant: montant,
    p_motif: texte(String(formData.get('motif') ?? ''), 240),
  })
  if (error) return { erreur: 'L’avoir n’a pas pu être créé. Réessaie.', valeurs }

  revalidatePath('/', 'layout')
  redirect(`/factures/${facture.id}`)
}

// ---------- Suivi des chèques : dépôt à la banque, encaissement, rejet ----------

const MOTIFS_REJET = ['Sans provision', 'Signature ou montant non conforme', 'Autre'] as const

async function chequeAMoi(id: string) {
  const paiement = await lirePaiement(id)
  return paiement && paiement.mode === 'cheque' ? paiement : null
}

// Le chèque est déposé à la banque, avec le scan du bordereau si on l'a.
export async function deposerCheque(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const cheque = await chequeAMoi(String(formData.get('id') ?? ''))
  if (!cheque) return { erreur: 'Ce chèque est introuvable.', valeurs }
  if (cheque.cheque_statut !== 'recu') return { erreur: 'Ce chèque est déjà déposé.', valeurs }
  const date = String(formData.get('date') ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date du dépôt.', valeurs }
  const piece = texte(formData.get('justificatif'), 300)
  // Trésorerie : le compte où il est déposé (il y entre à son encaissement). Sans compte, la banque se saisit à la main.
  const choisi = String(formData.get('compte_id') ?? '')
  const compte = choisi ? (await listerComptes()).find((c) => c.id === choisi && c.genre === 'banque' && c.devise === 'DZD') : undefined
  if (choisi && !compte) return { erreur: 'Choisis le compte où tu déposes le chèque.', valeurs }

  const { error } = await supabase
    .from('paiements')
    .update({
      cheque_statut: 'depose',
      depot_date: date,
      depot_banque: compte ? [compte.nom, compte.banque].filter(Boolean).join(', ') : texte(formData.get('banque'), 120),
      depot_justificatif: piece && estAMoi(piece, moi) ? piece : '',
      ...(compte ? { compte_id: compte.id } : {}),
    })
    .eq('id', cheque.id)
  if (error) return { erreur: 'Le dépôt n’a pas pu être enregistré. Réessaie.', valeurs }
  revalidatePath('/', 'layout')
  redirect(`/factures/${cheque.facture_id}`)
}

// Le chèque apparaît sur le compte : il est encaissé.
export async function encaisserCheque(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return
  const cheque = await chequeAMoi(String(formData.get('id') ?? ''))
  if (!cheque || cheque.cheque_statut !== 'depose') return
  await supabase.from('paiements').update({ cheque_statut: 'encaisse', encaisse_date: aujourdhui() }).eq('id', cheque.id)
  revalidatePath('/', 'layout')
}

// La banque refuse le chèque : le paiement ne compte plus et son montant redevient à payer.
// Les frais de rejet prélevés par la banque vont dans les frais bancaires.
export async function rejeterCheque(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const cheque = await chequeAMoi(String(formData.get('id') ?? ''))
  if (!cheque) return { erreur: 'Ce chèque est introuvable.', valeurs }
  if (cheque.cheque_statut === 'rejete') return { erreur: 'Ce chèque est déjà rejeté.', valeurs }
  const date = String(formData.get('date') ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date du rejet.', valeurs }
  const motif = MOTIFS_REJET.find((m) => m === formData.get('motif')) ?? 'Autre'
  const precision = texte(formData.get('precision'), 160)
  const frais = lireMontant(formData.get('frais'))
  const piece = texte(formData.get('justificatif'), 300)

  const { error } = await supabase
    .from('paiements')
    .update({
      cheque_statut: 'rejete',
      rejet_date: date,
      rejet_motif: motif === 'Autre' && precision ? precision : motif,
      rejet_justificatif: piece && estAMoi(piece, moi) ? piece : '',
    })
    .eq('id', cheque.id)
  if (error) return { erreur: 'Le rejet n’a pas pu être enregistré. Réessaie.', valeurs }
  if (frais > 0) {
    const reference = `Chèque ${cheque.cheque_numero || cheque.id.slice(0, 8)}`
    await supabase.from('depenses').upsert(
      { date, libelle: `Frais de rejet du chèque, facture ${cheque.facture_numero}`, reference, marchand: cheque.cheque_banque, montant: frais, categorie: 'banque' },
      { onConflict: 'user_id,date,reference,libelle,montant', ignoreDuplicates: true },
    )
  }
  revalidatePath('/', 'layout')
  redirect(`/factures/${cheque.facture_id}`)
}

// Corriger une facture émise (demandé le 09/12/2026) : un avoir l'annule et une nouvelle facture la remplace, d'un coup.
// Les lignes sont les activités de la carte ; paiements et frais passent sur la nouvelle facture.
export async function corrigerFacture(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }

  const [facture, profil] = await Promise.all([lireFacture(String(formData.get('facture_id') ?? '')), lireProfil()])
  if (!facture) return { erreur: 'Cette facture est introuvable.', valeurs }
  if (facture.statut !== 'validee') return { erreur: 'Seule une facture émise se corrige.', valeurs }

  let choisies: { nom: string; code: string; montant: number }[]
  try {
    const acts: unknown = JSON.parse(String(formData.get('activites') ?? ''))
    choisies = (Array.isArray(acts) ? acts : [])
      .map((a) => {
        const lu = a as { code?: string; montant?: unknown }
        const carte = profil.activites.find((x) => x.code === String(lu.code ?? ''))
        return carte ? { ...carte, montant: lireMontant(String(lu.montant ?? '')) } : null
      })
      .filter((a): a is { nom: string; code: string; montant: number } => Boolean(a && a.montant > 0))
  } catch {
    return { erreur: 'La facture n’a pas pu être lue. Recharge la page et réessaie.', valeurs }
  }
  if (!choisies.length) return { erreur: 'Coche au moins une activité de ta carte et saisis son montant.', valeurs }
  const total = choisies.reduce((a, c) => a + c.montant, 0)
  if (total < facture.paye) return { erreur: `Le client a déjà payé ${da(facture.paye)} : la facture corrigée ne peut pas faire moins.`, valeurs }
  const lignes = lignesActivites(choisies, [total])?.[0]
  if (!lignes) return { erreur: 'Les montants n’ont pas pu être lus. Corrige-les.', valeurs }

  const date = String(formData.get('date') ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date de la facture corrigée.', valeurs }
  const echeance = String(formData.get('echeance') ?? '')
  if (!estDate(echeance)) return { erreur: 'Saisis l’échéance.', valeurs }
  if (echeance < date) return { erreur: 'L’échéance ne peut pas précéder la date de la facture.', valeurs }

  const client = await lireClient(facture.client_id)
  const manque = bloquants(profil, client ?? undefined)
  if (manque.length) return { erreur: `La facture ne peut pas être émise : ${manque.map((c) => c.titre.charAt(0).toLowerCase() + c.titre.slice(1)).join(', ')}.`, valeurs }

  const motif = texte(formData.get('motif'), 200)
  const { data: nouvelle, error } = await supabase.rpc('corriger_facture', {
    p_facture: facture.id,
    p_date: date,
    p_echeance: echeance,
    p_motif: motif ? `Correction : ${motif}` : `Correction de la facture ${facture.numero}`,
    p_lignes: lignes.map((l, position) => ({ ...l, position })),
  })
  if (error || !nouvelle) {
    const m = error?.message ?? ''
    if (m.includes('déjà corrigée')) return { erreur: 'Cette facture est déjà corrigée.', valeurs }
    if (m.includes('budget payé')) return { erreur: 'Cette facture est liée à un budget payé d’avance : fais un avoir à la place.', valeurs }
    return { erreur: 'La facture n’a pas pu être corrigée. Réessaie.', valeurs }
  }

  revalidatePath('/', 'layout')
  redirect(`/factures/${nouvelle as string}`)
}
