'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { dossierAuDepart, partagerDossierClient } from '@/lib/donnees-drive'
import { calculerBudget, direNumeros } from '@/lib/budgets'
import { aujourdhui } from '@/lib/calculs'
import { INDICATEURS_CLIENT, lireCaches } from '@/lib/colonnes-client'
import { estIdentifiant, listerCombinaisons, listerFacturesAvance } from '@/lib/donnees'
import { da, lireMontant, saisies, texte } from '@/lib/format'
import { notifier } from '@/lib/notifier'
import { utilisateur } from '@/lib/supabase/server'
import type { Combinaison, Etat } from '@/lib/types'

// Le choix reçu s'il est dans la liste, sinon le choix par défaut.
const parmi = <T extends string>(liste: readonly T[], recu: FormDataEntryValue | null, defaut: T): T => liste.find((x) => x === recu) ?? defaut

// Crée un client, ou le met à jour quand le formulaire porte son identifiant.
export async function enregistrerClient(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis enregistre de nouveau.', valeurs }

  // Les réglages de son espace. La gestion ne se règle que s'il paie la pub sur son propre compte,
  // et le plan média que pour une agence partenaire. Une agence qui crée tout voit toujours ses ad sets et ses ads.
  const type = parmi(['pro', 'particulier', 'agence'] as const, formData.get('type'), 'pro')
  const budget_ads = parmi(['avance', 'bc', 'compte_client'] as const, formData.get('budget_ads'), 'avance')
  const gestion = budget_ads === 'compte_client' ? parmi(['fixe', 'pourcentage'] as const, formData.get('gestion'), 'fixe') : null
  let gestion_pct: number | null = null
  if (gestion === 'pourcentage') {
    const saisi = String(formData.get('gestion_pct') ?? '').replace(/\s/g, '').replace(',', '.')
    const pct = saisi ? Math.round(Number(saisi) * 100) / 100 : NaN
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) return { erreur: 'Saisis le pourcentage de ta gestion, entre 0 et 100.', valeurs }
    gestion_pct = pct
  }
  const plan_agence = type === 'agence' ? parmi(['rien', 'campagnes', 'tout'] as const, formData.get('plan_agence'), 'rien') : null
  // Le retour visé (Nigrou analyste, 16/12/2026) : le chiffre d'affaires qu'il lui faut pour 1 DA de pub. Vide : Nigrou ne juge pas.
  let retour_vise: number | null = null
  const vise = String(formData.get('retour_vise') ?? '').replace(/\s/g, '').replace(',', '.')
  if (vise) {
    const v = Math.round(Number(vise) * 100) / 100
    if (!Number.isFinite(v) || v <= 0 || v > 1_000_000) return { erreur: 'Saisis le retour visé : un nombre plus grand que zéro, ou laisse le champ vide.', valeurs }
    retour_vise = v
  }
  // Accès à la plateforme (17/12/2026) : par défaut, non pour un particulier, oui pour une entreprise ou une agence.
  const acces = parmi(['oui', 'non'] as const, formData.get('acces'), type === 'particulier' ? 'non' : 'oui') === 'oui'
  const voit = parmi(['caches', 'visibles', 'resultats'] as const, formData.get('voit_adsets'), 'caches')
  const voit_adsets = plan_agence === 'tout' && voit === 'caches' ? 'visibles' : voit

  const fiche = {
    type,
    acces,
    budget_ads,
    gestion,
    gestion_pct,
    plan_agence,
    voit_adsets,
    retour_vise,
    nom: texte(formData.get('nom'), 160),
    nif: texte(formData.get('nif'), 40),
    nis: texte(formData.get('nis'), 40),
    rc: texte(formData.get('rc'), 60),
    article_imposition: texte(formData.get('article_imposition'), 40),
    contact: texte(formData.get('contact'), 120),
    adresse: texte(formData.get('adresse'), 240),
    telephone: texte(formData.get('telephone'), 40),
    email: texte(formData.get('email'), 160),
    mode_paiement: (['cheque', 'virement', 'especes'] as const).find((m) => m === formData.get('mode_paiement')) ?? null,
  }
  if (!fiche.nom) return { erreur: 'Saisis le nom ou la raison sociale du client.', valeurs }
  // Un particulier n'a pas ces champs dans le formulaire : ce qui est déjà enregistré reste tel quel.
  const absents = (['nif', 'nis', 'rc', 'article_imposition'] as const).filter((k) => !formData.has(k))
  for (const k of absents) delete (fiche as Partial<typeof fiche>)[k]

  const id = String(formData.get('id') ?? '')
  let cible = id
  if (id) {
    if (!estIdentifiant(id)) return { erreur: 'Ce client est introuvable.', valeurs }
    // Sans accès, pas d'espace : un compte déjà ouvert se retire d'abord, dans l'onglet « Espace client ».
    if (!acces) {
      const { data: ouvert } = await supabase.from('espaces').select('client_id').eq('client_id', id).maybeSingle()
      if (ouvert) return { erreur: 'Ce client a un compte dans son espace : retire d’abord son accès dans l’onglet « Espace client ».', valeurs }
    }
    const { error } = await supabase.from('clients').update(fiche).eq('id', id)
    if (error) return { erreur: /reste une agence/.test(error.message) ? 'Cette agence a des clients : elle reste une agence.' : 'Le client n’a pas pu être enregistré. Réessaie.', valeurs }
    // Les clients d'une agence suivent ses réglages : budget Ads, gestion, et ce qu'ils voient de leurs ad sets.
    if (type === 'agence') {
      const { error: suite } = await supabase.from('clients').update({ budget_ads, gestion, gestion_pct, voit_adsets }).eq('agence_id', id)
      if (suite) return { erreur: 'L’agence est enregistrée, mais ses clients n’ont pas pu suivre ses réglages. Réessaie.', valeurs }
    }
  } else {
    const { data, error } = await supabase.from('clients').insert(fiche).select('id').single()
    if (error || !data) return { erreur: 'Le client n’a pas pu être enregistré. Réessaie.', valeurs }
    cible = data.id as string
  }

  // Le groupe se désigne par son nom : il est créé s'il n'existe pas, et un nom vide sort le client de son groupe.
  const { error: rangement } = await supabase.rpc('ranger_client', { p_client: cible, p_groupe: texte(formData.get('groupe'), 120) })
  if (rangement) return { erreur: 'Le client est enregistré, mais son groupe n’a pas pu l’être. Réessaie.', valeurs }

  // Son dossier Drive : créé pour un nouveau client, partagé de nouveau si son email a changé. Après la réponse, sans l'attendre.
  const nouveau = !id
  // Créé depuis une demande du site : la demande garde le lien vers sa fiche et devient « Devenue client ».
  const demande = String(formData.get('demande') ?? '')
  if (nouveau && estIdentifiant(demande)) await supabase.from('demandes_site').update({ etat: 'client', client_id: cible }).eq('id', demande)
  after(async () => {
    if (nouveau) await dossierAuDepart(moi, cible)
    else await partagerDossierClient(moi, cible).catch(() => {})
  })

  // Toutes les pages sous /clients (liste, fiches, groupes) se mettent à jour.
  revalidatePath('/clients', 'layout')
  if (nouveau && demande) revalidatePath('/', 'layout')
  redirect(`/clients/${cible}`)
}

// « Indicateurs dans son espace » (maquette validée le 17/12/2026) : ce que ce client a le droit de voir dans le tableau
// de ses campagnes. Le formulaire envoie ce qui est décoché. Les clients d'une agence suivent ses réglages.
export async function enregistrerIndicateurs(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis enregistre de nouveau.' }
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Ce client est introuvable.' }
  const indicateurs_caches = lireCaches(formData.getAll('cache'))
  if (indicateurs_caches.length >= INDICATEURS_CLIENT.length) return { erreur: 'Coche au moins un indicateur.' }
  const { data, error } = await supabase.from('clients').update({ indicateurs_caches }).eq('id', id).select('type').maybeSingle()
  if (error || !data) return { erreur: 'Les indicateurs n’ont pas pu être enregistrés. Réessaie.' }
  if (data.type === 'agence') {
    const { error: suite } = await supabase.from('clients').update({ indicateurs_caches }).eq('agence_id', id)
    if (suite) return { erreur: 'L’agence est enregistrée, mais ses clients n’ont pas pu suivre ses réglages. Réessaie.' }
  }
  revalidatePath('/clients', 'layout')
  redirect(`/clients/${id}?onglet=espace`)
}

// ---------- Clients d'une agence ----------

// Renomme un client d'agence. L'agence peut aussi le faire, dans son espace.
export async function renommerClientAgence(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const id = String(formData.get('id') ?? '')
  const nom = texte(formData.get('nom'), 160).replace(/\s+/g, ' ')
  if (!estIdentifiant(id)) return { erreur: 'Ce client est introuvable.', valeurs }
  if (!nom) return { erreur: 'Saisis le nom du client.', valeurs }
  const { data, error } = await supabase.from('clients').update({ nom }).eq('id', id).not('agence_id', 'is', null).select('agence_id').maybeSingle()
  if (error || !data) return { erreur: 'Le client n’a pas pu être renommé. Réessaie.', valeurs }
  revalidatePath('/clients', 'layout')
  redirect(`/clients/${data.agence_id as string}`)
}

// Retire un client d'agence qui n'a ni bon de commande ni campagne. Les autres gardent leur historique.
export async function retirerClientAgence(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Ce client est introuvable.' }
  const { data: client } = await supabase.from('clients').select('agence_id').eq('id', id).maybeSingle()
  if (!client?.agence_id) return { erreur: 'Ce client est introuvable.' }
  const { count } = await supabase.from('budgets').select('id', { count: 'exact', head: true }).eq('client_id', id)
  if (count) return { erreur: 'Ce client a un bon de commande : il ne se retire pas, son historique reste.' }
  const { error } = await supabase.from('clients').delete().eq('id', id)
  if (error) return { erreur: 'Le client n’a pas pu être retiré. Réessaie.' }
  revalidatePath('/clients', 'layout')
  redirect(`/clients/${client.agence_id as string}`)
}

// Renomme un groupe de sociétés.
export async function renommerGroupe(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Ce groupe est introuvable.', valeurs }
  const nom = texte(formData.get('nom'), 120)
  if (!nom) return { erreur: 'Saisis le nom du groupe.', valeurs }
  const { error } = await supabase.from('groupes').update({ nom }).eq('id', id)
  if (error) return { erreur: error.code === '23505' ? 'Un autre groupe porte déjà ce nom.' : 'Le groupe n’a pas pu être renommé. Réessaie.', valeurs }
  // Toutes les pages sous /clients (liste, fiches, groupes) se mettent à jour.
  revalidatePath('/clients', 'layout')
  redirect(`/clients/groupe/${id}`)
}

// ---------- Budgets Ads ----------

// Nombre à virgule saisi (« 12,5 »), au centième ; null s'il est vide ou illisible.
const decimal = (v: FormDataEntryValue | null) => {
  const saisi = String(v ?? '')
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace(',', '.')
  if (!saisi) return null
  const n = Number(saisi)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null
}

// Un numéro de bon de commande donné : des lettres, des chiffres, et « . _ / - ».
const NUMERO_BC = /^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,39}$/
// Le seul retour accepté après la création : l'écran « Attribuer en lot », avec sa période.
const RETOUR_LOT = /^\/media-buying\/attribuer-lot(\?[a-z]+=[a-z0-9-]+(&[a-z]+=[a-z0-9-]+)*)?$/

// Crée un budget Ads : un bon de commande, ou un budget payé d'avance sur la facture choisie.
// Les leviers (commission, part dépensée en pub, taux, frais de transaction) sont figés à la création.
export async function creerBudget(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const clientId = String(formData.get('client_id') ?? '')
  if (!estIdentifiant(clientId)) return { erreur: 'Ce client est introuvable.', valeurs }
  const { data: client } = await supabase.from('clients').select('id,budget_ads').eq('id', clientId).maybeSingle()
  if (!client) return { erreur: 'Ce client est introuvable.', valeurs }
  if (client.budget_ads === 'compte_client') return { erreur: 'Ce client paie la pub sur son propre compte : il n’a pas de budget vendu.', valeurs }
  const avance = client.budget_ads === 'avance'

  const budget = lireMontant(formData.get('budget'))
  const commission = decimal(formData.get('commission_pct'))
  const part = decimal(formData.get('part_pct'))
  const taux = decimal(formData.get('taux'))
  const transaction = decimal(formData.get('transaction_pct'))
  if (budget <= 0) return { erreur: 'Saisis le budget vendu au client.', valeurs }
  if (commission === null || commission < 0 || commission > 100) return { erreur: 'Saisis la commission, entre 0 et 100 %.', valeurs }
  if (part === null || part <= 0 || part > 100) return { erreur: 'Saisis la part dépensée en pub, entre 1 et 100 %.', valeurs }
  if (taux === null || taux <= 0) return { erreur: 'Saisis le taux du dollar.', valeurs }
  if (transaction === null || transaction < 0 || transaction > 100) return { erreur: 'Saisis les frais de transaction, entre 0 et 100 %.', valeurs }

  // Budget payé d'avance : la facture choisie est payée, et le budget avec sa commission tient dans ce que le client a payé
  // (cette facture, et les autres factures payées du même devis). Le reste, ce sont ses autres prestations.
  let factureId: string | null = null
  if (avance) {
    const choisie = String(formData.get('facture_id') ?? '')
    const facture = (await listerFacturesAvance(clientId)).find((f) => f.id === choisie)
    if (!facture) return { erreur: 'Choisis la facture d’avance payée.', valeurs }
    const { total } = calculerBudget({ budget, commission_pct: commission, part_pct: part, taux, transaction_pct: transaction })
    if (total > facture.ensemble) {
      const payees = facture.avec.length ? `Les factures ${direNumeros([facture.numero, ...facture.avec.map((x) => x.numero)].sort((x, y) => x.localeCompare(y, 'fr')))} font ${da(facture.ensemble)}` : `La facture ${facture.numero} est de ${da(facture.ensemble)}`
      return { erreur: `${payees}. Le budget et sa commission font ${da(total)} : c’est ${da(total - facture.ensemble)} de trop.`, valeurs }
    }
    factureId = facture.id
  }

  // Attribution en lot : le bon de commande naît avec le numéro du client, lu dans le nom de ses campagnes.
  const numero = avance ? '' : texte(formData.get('numero'), 40)
  if (numero && !NUMERO_BC.test(numero)) return { erreur: 'Ce numéro de bon de commande est illisible.', valeurs }

  const { error } = await supabase.rpc('creer_budget', {
    p_client: clientId,
    p_facture: factureId,
    p_budget: budget,
    p_commission: commission,
    p_part: part,
    p_taux: taux,
    p_transaction: transaction,
    // Sans numéro donné, rien n'est envoyé : le bon prend le suivant de la série.
    ...(numero ? { p_numero: numero } : {}),
  })
  if (error) {
    if (error.code === '23505') return { erreur: `Un bon de commande porte déjà le numéro ${numero || 'suivant'}.`, valeurs }
    return { erreur: avance ? 'Le budget n’a pas pu être ajouté. Réessaie.' : 'Le bon de commande n’a pas pu être créé. Réessaie.', valeurs }
  }

  // Créé depuis « Attribuer en lot » : on y retourne, ses campagnes sont prêtes.
  const retour = String(formData.get('retour') ?? '')
  revalidatePath('/', 'layout')
  redirect(RETOUR_LOT.test(retour) ? retour : `/clients/${clientId}`)
}

// Accepte un bon de commande créé par un client : mes leviers se figent, et son budget s'ouvre.
export async function accepterBudget(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Ce bon de commande est introuvable.', valeurs }
  const commission = decimal(formData.get('commission_pct'))
  const part = decimal(formData.get('part_pct'))
  const taux = decimal(formData.get('taux'))
  const transaction = decimal(formData.get('transaction_pct'))
  if (commission === null || commission < 0 || commission > 100) return { erreur: 'Saisis la commission, entre 0 et 100 %.', valeurs }
  if (part === null || part <= 0 || part > 100) return { erreur: 'Saisis la part dépensée en pub, entre 1 et 100 %.', valeurs }
  if (taux === null || taux <= 0) return { erreur: 'Saisis le taux du dollar.', valeurs }
  if (transaction === null || transaction < 0 || transaction > 100) return { erreur: 'Saisis les frais de transaction, entre 0 et 100 %.', valeurs }
  const { data: budget } = await supabase.from('budgets').select('id,client_id,etat').eq('id', id).maybeSingle()
  if (!budget || budget.etat !== 'attente') return { erreur: 'Ce bon de commande n’attend plus de réponse.', valeurs }
  const { error } = await supabase.rpc('accepter_budget', { p_budget: id, p_commission: commission, p_part: part, p_taux: taux, p_transaction: transaction })
  if (error) return { erreur: 'Le bon de commande n’a pas pu être accepté. Réessaie.', valeurs }
  const { data: accepte } = await supabase.from('budgets').select('numero,budget').eq('id', id).maybeSingle()
  await notifier(supabase, budget.client_id as string, { titre: 'Bon de commande accepté', detail: `${(accepte?.numero as string | null) ?? 'Bon de commande'}, ${da(Number(accepte?.budget ?? 0))}. Son plan média peut se préparer.`, lien: `/espace/clients/${budget.client_id as string}/plan` })
  revalidatePath('/', 'layout')
  redirect(`/clients/${budget.client_id as string}/budgets/${id}`)
}

// Refuse un bon de commande créé par un client, toujours avec un motif : le client le lit dans son espace.
export async function refuserBudget(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Ce bon de commande est introuvable.', valeurs }
  const motif = texte(formData.get('motif'), 500)
  if (!motif) return { erreur: 'Écris le motif du refus : le client le reçoit.', valeurs }
  const { error } = await supabase.rpc('refuser_budget', { p_budget: id, p_motif: motif })
  if (error) return { erreur: 'Le bon de commande n’a pas pu être refusé. Réessaie.', valeurs }
  revalidatePath('/', 'layout')
  redirect('/a-valider')
}

// Marque une demande de campagne comme traitée.
export async function traiterDemande(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const id = String(formData.get('id') ?? '')
  if (!moi || !estIdentifiant(id)) return
  await supabase.from('demandes').update({ etat: 'classee', traitee_le: aujourdhui() }).eq('id', id)
  revalidatePath('/', 'layout')
}

// Enregistre une combinaison (commission et part dépensée en pub), puis rend la liste à jour.
export async function enregistrerCombinaison(commission: number, part: number): Promise<{ erreur?: string; combinaisons?: Combinaison[] }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }
  const c = Math.round(Number(commission) * 100) / 100
  const p = Math.round(Number(part) * 100) / 100
  if (!Number.isFinite(c) || c < 0 || c > 100 || !Number.isFinite(p) || p <= 0 || p > 100)
    return { erreur: 'Saisis d’abord la commission et la part dépensée en pub.' }
  const { error } = await supabase.from('combinaisons').insert({ commission_pct: c, part_pct: p })
  // Déjà enregistrée (code 23505) : rien à faire.
  if (error && error.code !== '23505') return { erreur: 'La combinaison n’a pas pu être enregistrée. Réessaie.' }
  return { combinaisons: await listerCombinaisons() }
}
