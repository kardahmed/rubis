'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { aujourdhui, calculerLigne, estDate, lireRemise } from '@/lib/calculs'
import { estIdentifiant } from '@/lib/donnees'
import { lireEntier, lireMontant, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import { lirePlan } from '@/lib/plan'
import { comparerContenus, lireContenu } from '@/lib/versions'
import type { Etat } from '@/lib/types'

type Saisie = {
  client_id?: string
  date?: string
  valable_jusqu?: string
  acompte?: string
  // Remise sur le total : « 130000 » (DA) ou « 10 % ».
  remise_globale?: string
  premiere_echeance?: string
  mention_tva?: string
  lignes?: { service_id?: string | null; designation?: string; description?: string; quantite?: string; unite?: string; prix?: string; remise?: string }[]
  annuels?: { nom?: string; prix?: string; cout?: number }[]
  // Le plan (page 2 du PDF) : null sans plan.
  plan?: unknown
}

type Base = Awaited<ReturnType<typeof utilisateur>>['supabase']

// Écrit le devis (lignes, annuels, plan, remise). Un devis accepté pas encore facturé se rouvre d'abord :
// il redevient « à renvoyer » (demandé le 09/12/2026). Rend l'identifiant du devis, ou une erreur.
async function ecrire(supabase: Base, id: string, donnees: string): Promise<{ devisId: string } | { erreur: string }> {
  let saisie: Saisie
  try {
    saisie = JSON.parse(donnees) as Saisie
  } catch {
    return { erreur: 'Le devis n’a pas pu être lu. Recharge la page et réessaie.' }
  }
  if (id && !estIdentifiant(id)) return { erreur: 'Ce devis est introuvable.' }

  const clientId = String(saisie.client_id ?? '')
  if (!estIdentifiant(clientId)) return { erreur: 'Choisis le client du devis.' }
  const date = String(saisie.date ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date du devis.' }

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
  if (!lignes.length) return { erreur: 'Ajoute au moins un service au devis.' }

  const annuels = (Array.isArray(saisie.annuels) ? saisie.annuels : [])
    .slice(0, 30)
    .map((a) => ({ nom: texte(String(a.nom ?? ''), 120), prix_an: lireMontant(String(a.prix ?? '')), cout_an: lireMontant(String(a.cout ?? 0)) }))
    .filter((a) => a.nom)
    .map((a, position) => ({ ...a, position }))

  if (id) {
    const { data: present } = await supabase.from('devis').select('statut').eq('id', id).maybeSingle()
    if (present?.statut === 'accepte') {
      const { error: rouvert } = await supabase.rpc('noter_negociation_devis', { p_devis: id, p_jour: aujourdhui(), p_demande: 'Modifié après acceptation', p_montant: null })
      if (rouvert) return { erreur: rouvert.message.includes('déjà facturé') ? 'Ce devis est déjà facturé : il ne se modifie plus. Corrige sa facture.' : 'Le devis n’a pas pu être rouvert. Réessaie.' }
    }
  }

  const valable = String(saisie.valable_jusqu ?? '')
  const echeance = String(saisie.premiere_echeance ?? '')
  const { data: enregistre, error } = await supabase.rpc('enregistrer_devis', {
    p_id: id || null,
    p_devis: {
      client_id: clientId,
      date,
      valable_jusqu: estDate(valable) ? valable : '',
      acompte_pct: lireEntier(String(saisie.acompte ?? ''), 50, 100),
      premiere_echeance: annuels.length && estDate(echeance) ? echeance : '',
      mention_tva: texte(String(saisie.mention_tva ?? ''), 240),
    },
    p_lignes: lignes.map((l, position) => ({ ...l, position })),
    p_annuels: annuels,
  })
  if (error || !enregistre) return { erreur: 'Le devis n’a pas pu être enregistré. Réessaie.' }
  const devisId = enregistre as string

  // Le plan et la remise sur le total, à part des lignes : le plan vérifié champ par champ (rien d'utile = pas de plan),
  // la remise lue comme celle d'une ligne (« 130000 » ou « 10 % »). Jamais sur un devis accepté ou refusé.
  const remise = lireRemise(String(saisie.remise_globale ?? ''))
  const { error: erreurPlan } = await supabase
    .from('devis')
    .update({ plan: lirePlan(saisie.plan), remise_type: remise.type, remise_valeur: remise.valeur })
    .eq('id', devisId)
    .not('statut', 'in', '(accepte,refuse)')
  if (erreurPlan) return { erreur: 'Le devis est enregistré, mais pas son plan ni sa remise. Enregistre de nouveau.' }
  return { devisId }
}


// Enregistre un devis, puis applique l'action demandée : envoyé, accepté ou refusé.
export async function enregistrerDevis(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis enregistre de nouveau.' }
  const id = String(formData.get('id') ?? '')
  const intention = String(formData.get('intention') ?? 'enregistrer')
  const ecrit = await ecrire(supabase, id, String(formData.get('donnees') ?? ''))
  if ('erreur' in ecrit) return { erreur: ecrit.erreur }
  const devisId = ecrit.devisId

  // La demande du client, facultative : elle part dans l'historique avec la version envoyée.
  const demande = texte(formData.get('demande'), 1000)
  if (demande && (intention === 'envoyer' || intention === 'accepter')) {
    const { data: present } = await supabase.from('devis').select('statut').eq('id', devisId).maybeSingle()
    if (present?.statut === 'envoye' || present?.statut === 'negociation')
      await supabase.rpc('noter_negociation_devis', { p_devis: devisId, p_jour: aujourdhui(), p_demande: demande, p_montant: null })
  }

  const suite = await changerStatut(supabase, devisId, intention)
  if (suite) return { erreur: suite }

  revalidatePath('/devis')
  revalidatePath(`/devis/${devisId}`)
  // Accepté : la fenêtre « Facturer » s'ouvre tout de suite (demandé le 09/12/2026).
  if (intention === 'accepter') redirect(`/devis/${devisId}/facturer`)
  if (!id) redirect(`/devis/${devisId}`)
  // Le message dit ce qui vient de se passer, comme le bouton confirmé.
  const fait: Record<string, string> = { accepter: 'Devis marqué comme accepté.', refuser: 'Devis marqué comme refusé.' }
  return { ok: fait[intention] ?? 'Devis enregistré.' }
}

async function changerStatut(supabase: Base, id: string, intention: string): Promise<string | null> {
  const jour = aujourdhui()
  if (intention === 'envoyer') {
    // Chaque envoi fige une version ; à partir de la deuxième, ce qui a changé depuis la précédente part dans l'historique.
    const [contenu, derniere] = await Promise.all([
      supabase.rpc('contenu_devis', { p_devis: id }),
      supabase.from('devis_versions').select('numero,contenu').eq('devis_id', id).order('numero', { ascending: false }).limit(1).maybeSingle(),
    ])
    const avant = lireContenu(derniere.data?.contenu)
    const apres = lireContenu(contenu.data)
    if (contenu.error || derniere.error || !apres) return 'Le devis est enregistré, mais il n’a pas pu être marqué comme envoyé.'
    const changements = avant ? comparerContenus(avant, apres) : []
    if (avant && !changements.length) return `Rien n’a changé depuis la version ${derniere.data?.numero} : le client l’a déjà.`
    const { error } = await supabase.rpc('envoyer_version_devis', { p_devis: id, p_changements: changements })
    return error ? 'Le devis est enregistré, mais il n’a pas pu être marqué comme envoyé.' : null
  }
  if (intention === 'accepter') {
    // Des changements pas encore envoyés : la nouvelle version part d'abord (un seul clic, demandé le 09/12/2026).
    const envoi = await changerStatut(supabase, id, 'envoyer')
    if (envoi && !envoi.startsWith('Rien n’a changé')) return envoi
    // Accepte le devis et crée l'abonnement du client s'il y a des paiements annuels.
    const { error } = await supabase.rpc('accepter_devis', { p_id: id })
    if (!error) revalidatePath('/abonnements')
    if (error?.message.includes('pas encore envoyée')) return 'Marque d’abord la nouvelle version comme envoyée : le client ne l’a pas encore.'
    return error ? 'Le devis est enregistré, mais il n’a pas pu être marqué comme accepté.' : null
  }
  if (intention === 'refuser') {
    const { error } = await supabase.from('devis').update({ statut: 'refuse', repondu_le: jour }).eq('id', id).in('statut', ['brouillon', 'envoye', 'negociation'])
    return error ? 'Le devis est enregistré, mais il n’a pas pu être marqué comme refusé.' : null
  }
  return null
}

// « Le client négocie » : sa demande entre dans l'historique et le devis passe « En négociation ».
export async function noterNegociation(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }
  const id = String(formData.get('devis_id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Ce devis est introuvable.' }
  const valeurs = { date: String(formData.get('jour_demande') ?? ''), montant: String(formData.get('montant') ?? ''), demande: String(formData.get('demande') ?? '') }

  const jour = valeurs.date
  if (!estDate(jour)) return { erreur: 'Choisis la date de la demande.', valeurs }
  if (jour > aujourdhui()) return { erreur: 'Choisis la date d’aujourd’hui ou d’un jour passé.', valeurs }
  const demande = texte(formData.get('demande'), 1000)
  if (!demande) return { erreur: 'Écris ce que le client demande.', valeurs }
  const montant = valeurs.montant.trim() ? lireMontant(valeurs.montant) : null

  const { error } = await supabase.rpc('noter_negociation_devis', { p_devis: id, p_jour: jour, p_demande: demande, p_montant: montant })
  if (error) {
    const envoye = error.message.includes('Seul un devis envoyé')
    if (error.message.includes('déjà facturé')) return { erreur: 'Ce devis est déjà facturé : il ne peut plus changer.', valeurs }
    return { erreur: envoye ? 'Seul un devis envoyé peut être négocié.' : 'La demande n’a pas pu être enregistrée. Réessaie.', valeurs }
  }
  revalidatePath('/devis')
  revalidatePath(`/devis/${id}`)
  redirect(`/devis/${id}`)
}

// Enregistrement automatique pendant la saisie (demandé le 09/12/2026) : rien d'autre ne change.
export async function autoEnregistrerDevis(id: string, donnees: string): Promise<{ ok?: string; erreur?: string }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi.' }
  if (!estIdentifiant(id)) return { erreur: 'Ce devis est introuvable.' }
  const ecrit = await ecrire(supabase, id, donnees)
  if ('erreur' in ecrit) return { erreur: ecrit.erreur }
  revalidatePath('/devis')
  revalidatePath(`/devis/${id}`)
  return { ok: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' }) }
}
