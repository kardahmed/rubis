'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { OBJECTIFS, PAYS, PLATEFORMES, WILAYAS, ecrireZone, lireZone, partiesObjectif, performancesDe } from '@/lib/ads'
import { estIdentifiant } from '@/lib/donnees'
import { PREREGLAGES_CLIENT, estIndicateurClient } from '@/lib/colonnes-client'
import { CHANGEMENTS, type Changement, type QuoiChangement } from '@/lib/demandes-plan'
import { lireAdsClientAgence, lireMonEspace, lirePlanBC, societesDeLEspace } from '@/lib/espace-client'
import { lireRecommandation, texteDemandeBudget } from '@/lib/recommandation'
import { LIEN_SUR, lirePlan } from '@/lib/plan-agence'
import { estLien, estNombre, lireMontant, saisies, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import { temoinColonnesVue } from '@/lib/vue-client'
import type { Etat } from '@/lib/types'

const SESSION = 'Votre session a expiré. Reconnectez-vous, puis réessayez.'

// Actions de l'espace d'un client. Chacune passe par une fonction « espace_… » de la base,
// qui retrouve le client d'après le compte connecté : rien ne vient du formulaire pour dire qui il est.

// Le client dit « C'est fait » pour le partage des accès d'une plateforme.
export async function accesFait(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const plateforme = PLATEFORMES.find((p) => p === formData.get('plateforme'))
  if (!moi || !plateforme) return
  await supabase.rpc('espace_acces_fait', { p_plateforme: plateforme })
  revalidatePath('/espace', 'layout')
}

// Une entreprise crée son bon de commande : le budget seulement. Il attend l'accord de son agence.
// Une agence le crée pour un de ses clients (« client_id ») : la base vérifie que ce client est bien à elle.
export async function creerBonDeCommande(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  if (!estNombre(formData.get('budget'))) return { erreur: 'Le budget s’écrit en chiffres, par exemple 500 000.', valeurs }
  const budget = lireMontant(formData.get('budget'))
  if (budget <= 0) return { erreur: 'Indiquez votre budget publicitaire.', valeurs }
  const client = String(formData.get('client_id') ?? '')
  if (client && !estIdentifiant(client)) return { erreur: 'Ce client est introuvable.', valeurs }
  const { data, error } = client
    ? await supabase.rpc('espace_agence_creer_bc', { p_client: client, p_budget: budget })
    : await supabase.rpc('espace_creer_bc', { p_budget: budget })
  if (error || !data)
    return { erreur: /attendent/.test(error?.message ?? '') ? 'Plusieurs bons de commande attendent déjà la réponse de votre agence.' : 'Le bon de commande n’a pas pu être créé. Réessayez.', valeurs }
  revalidatePath('/espace', 'layout')
  redirect(client ? `/espace/clients/${client}` : `/espace/devis/bc/${data as string}`)
}

// Une entreprise demande une campagne, champ par champ. La demande arrive dans ma file « À valider ».
export async function demanderCampagne(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const plateforme = PLATEFORMES.find((p) => p === formData.get('plateforme'))
  const objectif = OBJECTIFS.find((o) => o.nom === formData.get('objectif'))?.nom
  // Une ligne : jamais de retour à la ligne, qui pourrait imiter un autre champ de la demande.
  const ligne = (n: string, max: number) => texte(formData.get(n), max).replace(/\s+/g, ' ')
  const lieu = ligne('lieu', 80)
  if (!plateforme) return { erreur: 'Choisissez la plateforme.', valeurs }
  // Le lieu et la performance doivent exister pour cet objectif de campagne.
  if (!objectif || !performancesDe(partiesObjectif(objectif).campagne, lieu).includes(partiesObjectif(objectif).performance))
    return { erreur: 'Choisissez l’objectif de campagne, le lieu de conversion et l’objectif de performance.', valeurs }
  // La zone ne garde que des pays et des wilayas de la liste.
  const connus = new Set([...PAYS, ...WILAYAS])
  const z = lireZone(ligne('zone', 600))
  const zone = ecrireZone(z.inclus.filter((x) => connus.has(x)), z.exclus.filter((x) => connus.has(x)))
  if (!zone || zone.startsWith('sauf')) return { erreur: 'Choisissez au moins un lieu à inclure.', valeurs }
  if (!estNombre(formData.get('budget'))) return { erreur: 'Le budget s’écrit en chiffres, par exemple 500 000.', valeurs }
  const budget = lireMontant(formData.get('budget'))
  const lien = ligne('lien', 300)
  // Le lien de destination : une adresse https://, ou un numéro WhatsApp.
  if (lien && !estLien(lien) && !/^\+?[\d\s]{8,20}$/.test(lien)) return { erreur: 'Le lien de destination doit commencer par https://, ou être un numéro WhatsApp.', valeurs }
  const drive = ligne('drive', 300)
  if (drive && !estLien(drive)) return { erreur: 'Le lien de vos visuels doit commencer par https://.', valeurs }
  const date = (n: string) => (/^\d{4}-\d{2}-\d{2}$/.test(String(formData.get(n) ?? '')) ? String(formData.get(n)) : '')
  const debut = date('debut')
  const fin = date('fin')
  if (debut && fin && fin < debut) return { erreur: 'La fin prévue doit venir après le début.', valeurs }
  const fr = (j: string) => j.split('-').reverse().join('/')
  const bc = ligne('bc_label', 120)
  const lignes = [
    `Plateforme : ${plateforme}`,
    `Objectif de campagne : ${partiesObjectif(objectif).campagne}`,
    `Lieu de conversion : ${lieu}`,
    `Objectif de performance : ${partiesObjectif(objectif).performance}`,
    `Zone : ${zone}`,
    budget > 0 ? `Budget souhaité : ${budget.toLocaleString('fr-FR').replace(/\u202f/g, ' ')} DA` : '',
    bc ? `Bon de commande : ${bc}` : '',
    debut ? `Début souhaité : ${fr(debut)}` : '',
    fin ? `Fin prévue : ${fr(fin)}` : '',
    lien ? `Lien de destination : ${lien}` : '',
    drive ? `Visuels : ${drive}` : '',
    // Les précisions restent à la fin, sur une seule ligne.
    ligne('texte', 600) ? `Précisions : ${ligne('texte', 600)}` : '',
  ].filter(Boolean)
  // Une agence demande pour un de ses clients (« client_id ») : la base vérifie que ce client est bien à elle.
  const client = String(formData.get('client_id') ?? '')
  if (client && !estIdentifiant(client)) return { erreur: 'Ce client est introuvable.', valeurs }
  const { error } = client
    ? await supabase.rpc('espace_agence_demander', { p_client: client, p_texte: lignes.join('\n') })
    : await supabase.rpc('espace_demander_campagne', { p_texte: lignes.join('\n') })
  if (error) return { erreur: /attendent/.test(error.message) ? 'Plusieurs demandes attendent déjà la réponse de votre agence.' : 'Votre demande n’a pas pu être envoyée. Réessayez.', valeurs }
  revalidatePath('/espace', 'layout')
  redirect(client ? `/espace/clients/${client}` : '/espace/demandes')
}

// « Demander ce budget » (proposition validée par Ahmad le 27/12/2026) : le budget de test de sa dernière analyse validée,
// relu dans la base (rien ne vient du formulaire, sauf l'analyse qu'il avait sous les yeux), envoyé comme une demande de
// campagne : elle arrive dans ma file « À valider » et dans « Mes demandes ».
export async function demanderBudget(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const analyse = String(formData.get('analyse') ?? '')
  const societe = String(formData.get('societe') ?? '')
  if (!estIdentifiant(analyse) || !estIdentifiant(societe)) return { erreur: 'Cette recommandation est introuvable.' }
  const [espace, reco] = await Promise.all([lireMonEspace(), lireRecommandation(societe, [])])
  if (!espace || !reco || reco.analyse !== analyse) return { erreur: 'Cette recommandation a changé : rechargez la page.' }
  const { error } = await supabase.rpc('espace_demander_campagne', { p_texte: texteDemandeBudget(reco, societesDeLEspace(espace).length > 1) })
  if (error) return { erreur: /attendent/.test(error.message) ? 'Plusieurs demandes attendent déjà la réponse de votre agence.' : 'Votre demande n’a pas pu être envoyée. Réessayez.' }
  revalidatePath('/espace', 'layout')
  redirect('/espace/demandes')
}

// Le client accepte un devis envoyé par son agence : son accord est enregistré avec sa date.
export async function accepterDevis(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Ce devis est introuvable.' }
  const { error } = await supabase.rpc('espace_accepter_devis', { p_devis: id })
  if (error)
    return {
      erreur: /expiré/.test(error.message)
        ? 'Cette offre a expiré : demandez un nouveau devis à votre agence.'
        : /attend pas/.test(error.message)
          ? 'Ce devis n’attend plus votre accord.'
          : /nouvelle version/.test(error.message)
            ? 'Une nouvelle version de ce devis est en préparation : vous pourrez l’accepter dès que votre agence vous l’enverra.'
            : 'Votre accord n’a pas pu être enregistré. Réessayez.',
    }
  revalidatePath('/espace', 'layout')
  return { ok: 'Votre accord est enregistré.' }
}

// ---------- Espace d'une agence ----------

// L'agence ajoute un de ses clients : son nom seulement. Il arrive avec « Accès à partager ».
export async function ajouterClient(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const nom = texte(formData.get('nom'), 160).replace(/\s+/g, ' ')
  if (!nom) return { erreur: 'Indiquez le nom du client.', valeurs }
  const { data, error } = await supabase.rpc('espace_agence_ajouter_client', { p_nom: nom })
  if (error || !data) return { erreur: /beaucoup/.test(error?.message ?? '') ? 'Vous avez déjà beaucoup de clients : écrivez à votre agence.' : 'Le client n’a pas pu être ajouté. Réessayez.', valeurs }
  revalidatePath('/espace', 'layout')
  redirect('/espace/clients')
}

// L'agence renomme un de ses clients.
export async function renommerClient(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const client = String(formData.get('client_id') ?? '')
  const nom = texte(formData.get('nom'), 160).replace(/\s+/g, ' ')
  if (!estIdentifiant(client)) return { erreur: 'Ce client est introuvable.', valeurs }
  if (!nom) return { erreur: 'Indiquez le nom du client.', valeurs }
  const { error } = await supabase.rpc('espace_agence_renommer_client', { p_client: client, p_nom: nom })
  if (error) return { erreur: 'Le client n’a pas pu être renommé. Réessayez.', valeurs }
  revalidatePath('/espace', 'layout')
  redirect('/espace/clients')
}

// L'agence retire un client qui n'a ni bon de commande ni campagne.
export async function retirerClient(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const client = String(formData.get('client_id') ?? '')
  if (!estIdentifiant(client)) return { erreur: 'Ce client est introuvable.' }
  const { error } = await supabase.rpc('espace_agence_retirer_client', { p_client: client })
  if (error) return { erreur: /bon de commande/.test(error.message) ? 'Ce client a un bon de commande : il ne se retire pas, son historique reste.' : 'Le client n’a pas pu être retiré. Réessayez.' }
  revalidatePath('/espace', 'layout')
  redirect('/espace/clients')
}

// L'agence dit « C'est fait » pour le partage des accès d'une plateforme, pour un de ses clients.
export async function accesFaitClient(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const client = String(formData.get('client_id') ?? '')
  const plateforme = PLATEFORMES.find((p) => p === formData.get('plateforme'))
  if (!moi || !plateforme || !estIdentifiant(client)) return
  await supabase.rpc('espace_agence_acces_fait', { p_client: client, p_plateforme: plateforme })
  revalidatePath('/espace', 'layout')
}

// L'agence enregistre le plan média d'un de ses clients en brouillon, ou l'envoie pour validation.
// Tout est relu et contrôlé ici, puis la base vérifie encore que le bon de commande est bien à elle, ouvert et sans plan.
export async function enregistrerPlanAgence(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const client = String(formData.get('client_id') ?? '')
  const budget = String(formData.get('budget_id') ?? '')
  if (!estIdentifiant(client) || !estIdentifiant(budget)) return { erreur: 'Ce bon de commande est introuvable.' }
  const envoyer = formData.get('envoyer') === '1'
  const ctx = await lirePlanBC(budget)
  if (!ctx || ctx.client.id !== client) return { erreur: 'Ce bon de commande est introuvable.' }
  if (ctx.niveau !== 'campagnes' && ctx.niveau !== 'tout') return { erreur: 'Le plan média de ce client est préparé par votre agence.' }
  if (ctx.bc.etat !== 'ouvert') return { erreur: 'Ce bon de commande n’est pas ouvert.' }
  if (ctx.campagnes > 0) return { erreur: 'Ce bon de commande a déjà son plan média.' }
  if (ctx.plan && (ctx.plan.etat === 'envoye' || ctx.plan.etat === 'accepte')) return { erreur: 'Ce plan a déjà été envoyé.' }
  let brut: unknown
  try {
    brut = JSON.parse(String(formData.get('campagnes') ?? '[]'))
  } catch {
    return { erreur: 'Ce plan n’a pas pu être lu. Réessayez.' }
  }
  const lu = lirePlan(brut, { niveau: ctx.niveau, plateformes: ctx.client.plateformes, limites: ctx.limites, budget: ctx.bc.budget }, envoyer)
  if ('erreur' in lu) return { erreur: lu.erreur }
  const { error } = await supabase.rpc('espace_agence_enregistrer_plan', { p_budget: budget, p_campagnes: lu.campagnes, p_envoyer: envoyer })
  if (error) return { erreur: /son plan média/.test(error.message) ? 'Ce bon de commande a déjà son plan média.' : /déjà été envoyé/.test(error.message) ? 'Ce plan a déjà été envoyé.' : 'Le plan n’a pas pu être enregistré. Réessayez.' }
  revalidatePath('/espace', 'layout')
  if (envoyer) redirect(`/espace/clients/${client}/plan/${budget}`)
  return { ok: 'Brouillon enregistré.' }
}

// L'agence demande de changer le plan accepté d'un de ses clients : budget, zone, lien, créatif, pause ou arrêt.
// Rien ne change avant ma réponse. Une pause ou un arrêt part avec un justificatif ; sans lui, la demande ne part pas.
export async function demanderModification(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const client = String(formData.get('client_id') ?? '')
  const budget = String(formData.get('budget_id') ?? '')
  if (!estIdentifiant(client) || !estIdentifiant(budget)) return { erreur: 'Ce plan est introuvable.' }
  const [ads, ctx] = await Promise.all([lireAdsClientAgence(client), lirePlanBC(budget)])
  const bc = ads.budgets.find((b) => b.id === budget)
  if (!bc || !ctx || ctx.client.id !== client) return { erreur: 'Ce plan est introuvable.' }
  if (bc.etat !== 'ouvert') return { erreur: 'Ce bon de commande n’est plus ouvert.' }
  const campagnes = ads.campagnes.filter((c) => c.budget_id === budget)
  let brut: unknown
  try {
    brut = JSON.parse(String(formData.get('changements') ?? '[]'))
  } catch {
    return { erreur: 'Cette demande n’a pas pu être lue. Réessayez.' }
  }
  if (!Array.isArray(brut) || brut.length === 0) return { erreur: 'Ajoutez au moins un changement.' }
  if (brut.length > 20) return { erreur: 'Une demande compte 20 changements au plus.' }
  const connus = new Set([...PAYS, ...WILAYAS])
  const changements: Changement[] = []
  const budgets = new Map(campagnes.map((c) => [c.id, c.budget_da]))
  for (const [i, v] of brut.entries()) {
    const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
    const n = `Changement ${i + 1}`
    const quoi = CHANGEMENTS.find(([q]) => q === o.quoi)?.[0]
    if (!quoi || quoi === 'ajout') return { erreur: `${n} : choisissez ce que vous voulez changer.` }
    const c = campagnes.find((x) => x.id === o.campagne_id)
    if (!c) return { erreur: `${n} : choisissez la campagne.` }
    if (c.etat === 'terminee') return { erreur: `${n} : cette campagne est terminée, elle ne change plus.` }
    if (changements.some((x) => x.campagne_id === c.id && x.quoi === quoi)) return { erreur: `${n} : ce changement est déjà dans la demande.` }
    const lien = ctx.liens.find((x) => x.campagne_id === c.id)
    let avant: string | number | null = null
    let apres: string | number | null = null
    const q = quoi as QuoiChangement
    if (q === 'budget') {
      const nouveau = lireMontant(String(o.apres ?? ''))
      if (!estNombre(String(o.apres ?? '')) || nouveau <= 0) return { erreur: `${n} : saisissez le nouveau budget, en chiffres.` }
      if (nouveau < c.consomme_da) return { erreur: `${n} : cette campagne a déjà consommé ${c.consomme_da.toLocaleString('fr-FR').replace(/\u202f/g, ' ')} DA, son budget ne peut pas descendre dessous.` }
      avant = c.budget_da
      apres = nouveau
      budgets.set(c.id, nouveau)
    } else if (q === 'zone') {
      const z = lireZone(texte(String(o.apres ?? ''), 600).replace(/\s+/g, ' '))
      const zone = ecrireZone(z.inclus.filter((x) => connus.has(x)), z.exclus.filter((x) => connus.has(x)))
      if (!zone || zone.startsWith('sauf')) return { erreur: `${n} : choisissez au moins un lieu à inclure.` }
      avant = c.zone
      apres = zone
    } else if (q === 'lien' || q === 'creatif') {
      const url = texte(String(o.apres ?? ''), 500).trim()
      if (!LIEN_SUR.test(url)) return { erreur: `${n} : le nouveau lien doit commencer par https://.` }
      avant = q === 'lien' ? (lien?.lien_url ?? null) : (lien?.drive_url ?? null)
      apres = url
    } else if (q === 'pause') {
      if (c.etat !== 'encours') return { erreur: `${n} : seule une campagne en cours se met en pause.` }
      avant = 'En cours'
      apres = 'En pause'
    } else {
      avant = c.etat === 'pause' ? 'En pause' : c.etat === 'alancer' ? 'À lancer' : 'En cours'
      apres = 'Terminée'
    }
    changements.push({ campagne_id: c.id, quoi: q, avant, apres })
  }
  // Le total des campagnes ne dépasse jamais le budget du bon de commande.
  const total = [...budgets.values()].reduce((s, x) => s + x, 0)
  if (total > bc.budget) return { erreur: `Après ces changements, le total des campagnes dépasserait le bon de commande de ${(total - bc.budget).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} DA.` }
  const justificatif = texte(formData.get('justificatif'), 600).replace(/\s+/g, ' ')
  if (changements.some((x) => x.quoi === 'pause' || x.quoi === 'arret') && !justificatif) return { erreur: 'Une pause ou un arrêt se demande avec un justificatif : écrivez-le.' }
  const message = texte(formData.get('message'), 600).replace(/\s+/g, ' ')
  const { error } = await supabase.rpc('espace_agence_demander_modif', { p_budget: budget, p_changements: changements, p_justificatif: justificatif, p_message: message })
  if (error) return { erreur: /attend déjà/.test(error.message) ? 'Une demande attend déjà la réponse de votre agence.' : 'Votre demande n’a pas pu être envoyée. Réessayez.' }
  revalidatePath('/espace', 'layout')
  redirect(`/espace/clients/${client}/plan/${budget}`)
}

// L'agence ouvre une notification : elle passe « lue », et sa page s'ouvre.
export async function ouvrirNotification(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const id = String(formData.get('id') ?? '')
  if (!moi || !estIdentifiant(id)) redirect('/espace/notifications')
  const { data } = await supabase.rpc('espace_notification_lue', { p_id: id })
  const lien = typeof data === 'string' && /^\/espace(\/[\w/-]*)?$/.test(data) ? data : '/espace/notifications'
  revalidatePath('/espace', 'layout')
  redirect(lien)
}

// Une notification de son espace (tous les clients, maquette validée le 21/12/2026) : lue, puis sa page s'ouvre.
export async function ouvrirEvenement(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const cle = String(formData.get('cle') ?? '').slice(0, 120)
  const lien = String(formData.get('lien') ?? '')
  if (moi && cle) await supabase.rpc('espace_evenement_lu', { p_cle: cle })
  revalidatePath('/espace', 'layout')
  redirect(/^\/espace(\/[\w/-]*)?$/.test(lien) ? lien : '/espace/notifications')
}

// « Tout marquer comme lu », pour les notifications de son espace.
export async function toutMarquerEvenementsLus() {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return
  await supabase.rpc('espace_evenement_lu', { p_cle: null })
  revalidatePath('/espace', 'layout')
}

// « Tout marquer comme lu ».
export async function toutMarquerLu() {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return
  await supabase.rpc('espace_notification_lue', { p_id: null })
  revalidatePath('/espace', 'layout')
}

// Résultats réels (ligne 8) : le client saisit ses rendez-vous, ses ventes et son chiffre d'affaires du mois.
// La base vérifie que le bon de commande est bien le sien (ou celui d'un client de son agence).
export async function saisirMesResultats(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const budget = String(formData.get('budget') ?? '')
  const mois = String(formData.get('mois') ?? '')
  if (!estIdentifiant(budget)) return { erreur: 'Ce bon de commande est introuvable.', valeurs }
  if (!/^\d{4}-\d{2}-01$/.test(mois)) return { erreur: 'Choisissez le mois.', valeurs }
  const entier = (v: FormDataEntryValue | null) => {
    const n = parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10)
    return Number.isFinite(n) ? n : 0
  }
  const chiffre = entier(formData.get('chiffre'))
  if (chiffre > 100_000_000_000_000) return { erreur: 'Ce chiffre d’affaires est trop grand.', valeurs }
  const { error } = await supabase.rpc('saisir_resultats', { p_budget: budget, p_mois: mois, p_rendez_vous: Math.min(entier(formData.get('rendez_vous')), 10_000_000), p_ventes: Math.min(entier(formData.get('ventes')), 10_000_000), p_chiffre: chiffre })
  if (error) return { erreur: 'Vos résultats n’ont pas pu être enregistrés. Réessayez.', valeurs }
  revalidatePath('/espace', 'layout')
  redirect('/espace/ads')
}

// ---------- Les colonnes du tableau de ses campagnes (maquettes validées le 17/12/2026) ----------

type Fait = { ok: true } | { probleme: string }
const REFUS = 'Rubis n’a pas pu enregistrer. Réessayez.'

// Le client choisit un préréglage de Rubis. Son choix reste en place à sa prochaine visite.
export async function choisirPrereglageClient(prereglage: string): Promise<Fait> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { probleme: SESSION }
  if (!PREREGLAGES_CLIENT.some((p) => p.cle === prereglage)) return { probleme: 'Préréglage inconnu.' }
  const { error } = await supabase.rpc('espace_choisir_colonnes', { p_prereglage: prereglage, p_colonnes: [] })
  if (error) return { probleme: REFUS }
  revalidatePath('/espace', 'layout')
  return { ok: true }
}

// « Appliquer » : les colonnes qu'il a cochées, dans l'ordre choisi. Ce que je ne lui montre pas ne s'affiche pas, même enregistré.
export async function appliquerColonnesClient(colonnes: string[]): Promise<Fait> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { probleme: SESSION }
  const cles = [...new Set((Array.isArray(colonnes) ? colonnes : []).filter(estIndicateurClient))].slice(0, 40)
  if (cles.length === 0) return { probleme: 'Cochez au moins une colonne.' }
  const { error } = await supabase.rpc('espace_choisir_colonnes', { p_prereglage: 'libre', p_colonnes: cles })
  if (error) return { probleme: REFUS }
  revalidatePath('/espace', 'layout')
  return { ok: true }
}

// Dans la vue client de sa fiche (maquette validée le 17/12/2026, rien ne s'y envoie) : mon choix de colonnes, préréglage ou
// colonnes cochées, pour mon regard seulement. Il va dans un témoin de mon navigateur, valable sur la vue de ce client ;
// le client garde son propre choix.
export async function colonnesVueClient(client: string, prereglage: string, colonnes: string[]): Promise<Fait> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { probleme: SESSION }
  if (!estIdentifiant(client)) return { probleme: 'Ce client est introuvable.' }
  const libre = prereglage === 'libre'
  if (!libre && !PREREGLAGES_CLIENT.some((p) => p.cle === prereglage)) return { probleme: 'Préréglage inconnu.' }
  const cles = libre ? [...new Set((Array.isArray(colonnes) ? colonnes : []).filter(estIndicateurClient))].slice(0, 40) : []
  if (libre && cles.length === 0) return { probleme: 'Cochez au moins une colonne.' }
  const { data, error } = await supabase.from('clients').select('id').eq('id', client).maybeSingle()
  if (error || !data) return { probleme: 'Ce client est introuvable.' }
  ;(await cookies()).set(temoinColonnesVue(client), JSON.stringify({ prereglage, colonnes: cles }), {
    path: `/apercu/${client}`,
    httpOnly: true,
    sameSite: 'lax',
    secure: true,
    maxAge: 60 * 60 * 24 * 180,
  })
  return { ok: true }
}
