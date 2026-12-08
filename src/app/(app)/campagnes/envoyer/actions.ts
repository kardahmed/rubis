'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { adsAEnvoyer, lireContexteEnvoi } from '@/lib/donnees-envoi'
import { jetonMeta, noterEchecMeta } from '@/lib/donnees-meta'
import { appelerMeta, ErreurMeta } from '@/lib/meta-api'
import { EVENEMENTS, STRATEGIES, creerAdSets, creerPubs, envoyerCampagne, lireEtatSurMeta, manqueObjet, preparerEnvoi, publierSurMeta, verifierPublication, type Enchere, type ObjetPromu } from '@/lib/meta-envoi'
import { aujourdhui } from '@/lib/calculs'
import { nomBudget } from '@/lib/budgets'
import { notifier } from '@/lib/notifier'
import { adminClient } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'

const CATEGORIES = ['', 'HOUSING', 'EMPLOYMENT', 'CREDIT', 'ISSUES_ELECTIONS_POLITICS']
// Retour sur la page d'envoi, avec ce qui vient de se passer (et la réponse de Meta s'il y en a une).
function retour(id: string, etat: string, message = ''): never {
  const page = `/campagnes/envoyer/${id}`
  revalidatePath(page)
  redirect(`${page}?etat=${etat}${message ? `&message=${encodeURIComponent(message.length > 700 ? `${message.slice(0, 700).replace(/\s+\S*$/, '')}…` : message)}` : ''}`)
}

const montant = (v: FormDataEntryValue | null) => {
  const s = String(v ?? '').replace(/[\s  ]/g, '').replace(',', '.')
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : 0
}

// Ce qui se choisit à l'envoi selon l'objectif, et la stratégie d'enchère. Les identifiants de Meta ne sont que des chiffres.
function lireObjetEtEnchere(formData: FormData): { objet: ObjetPromu; enchere: Enchere } {
  const chiffres = (k: string) => {
    const v = String(formData.get(k) ?? '').trim()
    return /^\d{1,32}$/.test(v) ? v : undefined
  }
  const evenement = String(formData.get('evenement') ?? '')
  const magasin = String(formData.get('magasin') ?? '').trim()
  const strategie = String(formData.get('strategie') ?? '') as Enchere['strategie']
  const objet: ObjetPromu = {
    pixel: chiffres('pixel'),
    evenement: EVENEMENTS.some(([v]) => v === evenement) ? evenement : undefined,
    formulaire: chiffres('formulaire'),
    app: chiffres('app'),
    magasin: /^https:\/\/(play\.google\.com|apps\.apple\.com|itunes\.apple\.com)\//.test(magasin) ? magasin : undefined,
    catalogue: chiffres('catalogue'),
    ensemble: chiffres('ensemble'),
  }
  const enchere: Enchere = {
    strategie: STRATEGIES.some(([v]) => v === strategie) ? strategie : 'LOWEST_COST_WITHOUT_CAP',
    montant: montant(formData.get('enchere_montant')) || undefined,
    roas: montant(formData.get('roas')) || undefined,
  }
  return { objet: Object.fromEntries(Object.entries(objet).filter(([, v]) => v)) as ObjetPromu, enchere }
}

// « Créer en brouillon sur Meta » : la campagne et ses ad sets y sont créés en pause. Ma confirmation, c'est ce bouton.
export async function envoyerAMeta(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) redirect('/campagnes')

  // Tout se revérifie ici : rien de ce que le formulaire envoie n'est cru sur parole.
  const ctx = await lireContexteEnvoi(id)
  if (!ctx) redirect('/campagnes')
  const { campagne: c, compte } = ctx
  if (c.plateforme !== 'Meta' || c.meta_campagne_id || c.meta_envoyee_le) retour(id, 'deja')
  if (!compte) retour(id, 'compte')
  const jeton = await jetonMeta(moi)
  if (!jeton) retour(id, 'reconnecter')
  const prep = await preparerEnvoi(jeton, c, ctx.audiences)
  if (prep.bloquants.length) retour(id, 'bloque')

  // La page parle au nom des pubs : elle est toujours demandée.
  const pageFb = String(formData.get('page') ?? '')
  const libre = ctx.pagesLibres.some((p) => p.id === pageFb)
  if (!ctx.pages.some((p) => p.id === pageFb) && !libre) retour(id, 'page')
  // Une page choisie parmi celles sans client se rattache à ce client.
  if (libre) await supabase.from('meta_pages').update({ client_id: ctx.client.id }).eq('id', pageFb).is('client_id', null)
  const categorie = String(formData.get('categorie') ?? '')
  if (!CATEGORIES.includes(categorie)) retour(id, 'erreur')
  const budgetCampagne = montant(formData.get('budget_campagne'))
  const budgetsAdSets = Object.fromEntries(c.adsets.map((s) => [s.id, montant(formData.get(`budget_${s.id}`))]))
  if (c.mode === 'cbo' ? budgetCampagne <= 0 : Object.values(budgetsAdSets).some((b) => b <= 0)) retour(id, 'budget')
  const { objet, enchere } = lireObjetEtEnchere(formData)
  const manque = manqueObjet(prep.reglage, objet)
  if (manque) retour(id, 'objet', manque)
  if ((enchere.strategie === 'COST_CAP' || enchere.strategie === 'LOWEST_COST_WITH_BID_CAP') && !enchere.montant) retour(id, 'objet', 'Donne le coût visé ou le plafond d’enchère.')
  if (enchere.strategie === 'LOWEST_COST_WITH_MIN_ROAS' && !enchere.roas) retour(id, 'objet', 'Donne le ROAS minimum.')
  await supabase.from('campagnes').update({ meta_objet: objet, enchere }).eq('id', id)

  // Un seul envoi, même si le bouton est cliqué deux fois : la campagne est marquée avant d'appeler Meta.
  const { data: pris } = await supabase.from('campagnes').update({ meta_envoyee_le: new Date().toISOString() }).eq('id', id).is('meta_envoyee_le', null).is('meta_campagne_id', null).select('id')
  if (!pris?.length) retour(id, 'deja')

  let r: Awaited<ReturnType<typeof envoyerCampagne>> | null = null
  try {
    r = await envoyerCampagne(jeton, c.nom, prep, { compte: compte.id, devise: compte.devise, page: pageFb, categorie, mode: c.mode, budgetCampagne, budgetsAdSets, debut: c.debut, objet, enchere })
  } catch (e) {
    // Rien n'est resté chez Meta (une campagne sans ad set est retirée aussitôt) : la campagne peut être renvoyée.
    await supabase.from('campagnes').update({ meta_envoyee_le: null }).eq('id', id)
    await noterEchecMeta(moi, 'envoi', e)
    retour(id, 'refus', e instanceof Error ? e.message : '')
  }
  if (!r) retour(id, 'erreur')

  // La campagne créée est reliée tout de suite, et ses ad sets créés aussi.
  await supabase.from('campagnes').update({ meta_campagne_id: r.campagne, meta_page_id: pageFb }).eq('id', id)
  for (const s of r.adsets) await supabase.from('adsets').update({ meta_adset_id: s.meta }).eq('id', s.id)
  // Elle apparaît dans « Sur Meta » sans attendre la lecture suivante, qui la complétera.
  await adminClient()
    .from('meta_campagnes')
    .upsert({ user_id: moi, id: r.campagne, compte_id: compte.id, nom: c.nom, objectif: prep.objectif, statut: 'PAUSED', etat: 'PAUSED', achat: 'AUCTION', cree_le: new Date().toISOString() }, { onConflict: 'user_id,id', ignoreDuplicates: true })
  await adminClient()
    .from('meta_lectures')
    .insert({ user_id: moi, quoi: 'envoi', compte_id: compte.id, etat: r.erreur ? 'erreur' : 'ok', lignes: 1 + r.adsets.length, duree_ms: 0, message: r.erreur ? r.erreur.message.slice(0, 400) : '' })
  revalidatePath('/campagnes')
  revalidatePath(`/clients/${ctx.client.id}/budgets/${ctx.budget.id}`)
  if (r.erreur) retour(id, 'partiel', r.erreur.message)

  // Puis les pubs, en pause aussi : le créatif de Drive, le texte et le titre de chaque ad.
  const sets = new Map(r.adsets.map((x) => [x.id, x.meta]))
  const ads = adsAEnvoyer({ ...c, adsets: c.adsets.map((s) => ({ ...s, meta_adset_id: sets.get(s.id) ?? null })) })
  const raison = await pubsVersMeta(moi, jeton, compte.id, pageFb, prep.reglage?.destination, ads, objet)
  revalidatePath(`/clients/${ctx.client.id}/budgets/${ctx.budget.id}`)
  if (raison) retour(id, 'pubs', raison)
  retour(id, 'envoye')
}

// Crée les pubs et relie chacune à son ad du plan. Rend la raison du premier ad qui n'a pas pu être créé.
async function pubsVersMeta(moi: string, jeton: string, compte: string, page: string, destination: string | undefined, ads: ReturnType<typeof adsAEnvoyer>, objet: ObjetPromu = {}) {
  if (ads.length === 0) return null
  const { supabase } = await utilisateur()
  const r = await creerPubs(jeton, compte, page, destination, ads, moi, objet)
  for (const x of r.creees) await supabase.from('ads').update({ meta_ad_id: x.meta }).eq('id', x.ad).is('meta_ad_id', null)
  await adminClient()
    .from('meta_lectures')
    .insert({ user_id: moi, quoi: 'pubs', compte_id: compte, etat: r.ratees.length ? 'erreur' : 'ok', lignes: r.creees.length, duree_ms: 0, message: r.ratees.map((x) => `${x.nom} : ${x.raison}`).join(' | ').slice(0, 400) })
  return r.ratees.length ? `${r.ratees.length > 1 ? `${r.ratees.length} pubs pas créées. ` : ''}${r.ratees[0].nom} : ${r.ratees[0].raison}` : null
}

// « Créer les pubs sur Meta » : les ads du plan pas encore sur Meta (ajoutés après l'envoi, ou ratés la première fois).
export async function creerPubsAMeta(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) redirect('/campagnes')
  const ctx = await lireContexteEnvoi(id)
  if (!ctx) redirect('/campagnes')
  const c = ctx.campagne
  if (!c.meta_campagne_id || !ctx.compte) retour(id, 'erreur')
  // Une campagne envoyée avant les pubs n'a pas gardé sa page : elle est demandée ici.
  const page = c.meta_page_id ?? String(formData.get('page') ?? '')
  const libre = ctx.pagesLibres.some((p) => p.id === page)
  if (!ctx.pages.some((p) => p.id === page) && !libre && page !== c.meta_page_id) retour(id, 'page')
  if (libre) await supabase.from('meta_pages').update({ client_id: ctx.client.id }).eq('id', page).is('client_id', null)
  const jeton = await jetonMeta(moi)
  if (!jeton) retour(id, 'reconnecter')
  const prep = await preparerEnvoi(jeton, c, ctx.audiences)
  if (!c.meta_page_id) await supabase.from('campagnes').update({ meta_page_id: page }).eq('id', id)
  const raison = await pubsVersMeta(moi, jeton, ctx.compte.id, page, prep.reglage?.destination, adsAEnvoyer(c), c.meta_objet ?? {})
  revalidatePath(`/clients/${ctx.client.id}/budgets/${ctx.budget.id}`)
  if (raison) retour(id, 'pubs', raison)
  retour(id, 'pubs_ok')
}

// « Créer les ad sets et leurs pubs sur Meta » : les ad sets du plan que Meta avait refusés à l'envoi (une page sans WhatsApp,
// un budget trop bas…). La page peut être changée ici : elle devient celle de la campagne.
export async function creerAdSetsAMeta(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) redirect('/campagnes')
  const ctx = await lireContexteEnvoi(id)
  if (!ctx) redirect('/campagnes')
  const { campagne: c, compte } = ctx
  if (!c.meta_campagne_id || !compte) retour(id, 'erreur')
  const manquants = c.adsets.filter((s) => !s.meta_adset_id).map((s) => s.id)
  if (manquants.length === 0) retour(id, 'pubs_ok')
  const pageFb = String(formData.get('page') ?? '')
  const libre = ctx.pagesLibres.some((p) => p.id === pageFb)
  if (!ctx.pages.some((p) => p.id === pageFb) && !libre) retour(id, 'page')
  if (libre) await supabase.from('meta_pages').update({ client_id: ctx.client.id }).eq('id', pageFb).is('client_id', null)
  const budgetsAdSets = Object.fromEntries(c.adsets.map((s) => [s.id, montant(formData.get(`budget_${s.id}`))]))
  if (c.mode === 'abo' && manquants.some((s) => !(budgetsAdSets[s] > 0))) retour(id, 'budget')
  const jeton = await jetonMeta(moi)
  if (!jeton) retour(id, 'reconnecter')
  const prep = await preparerEnvoi(jeton, c, ctx.audiences)
  const r = await creerAdSets(jeton, c.meta_campagne_id, prep.adsets, { compte: compte.id, devise: compte.devise, page: pageFb, categorie: '', mode: c.mode, budgetCampagne: 0, budgetsAdSets, debut: c.debut, objet: c.meta_objet ?? {}, enchere: c.enchere ?? {} }, manquants)
  for (const x of r.adsets) await supabase.from('adsets').update({ meta_adset_id: x.meta }).eq('id', x.id)
  await supabase.from('campagnes').update({ meta_page_id: pageFb }).eq('id', id)
  revalidatePath(`/clients/${ctx.client.id}/budgets/${ctx.budget.id}`)
  if (r.erreur) {
    await noterEchecMeta(moi, 'envoi', r.erreur)
    retour(id, 'partiel', r.erreur.message)
  }
  const sets = new Map(r.adsets.map((x) => [x.id, x.meta]))
  const ads = adsAEnvoyer({ ...c, adsets: c.adsets.map((s) => ({ ...s, meta_adset_id: s.meta_adset_id ?? sets.get(s.id) ?? null })) })
  const raison = await pubsVersMeta(moi, jeton, compte.id, pageFb, prep.reglage?.destination, ads, c.meta_objet ?? {})
  if (raison) retour(id, 'pubs', raison)
  retour(id, 'envoye')
}

// « Publier sur Meta » : les pubs, les ad sets puis la campagne passent en diffusion. Ma confirmation, c'est ce bouton.
// La campagne du plan passe « En cours », et le client la voit dans son espace.
export async function publierAMeta(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) redirect('/campagnes')
  const ctx = await lireContexteEnvoi(id)
  if (!ctx) redirect('/campagnes')
  const meta = ctx.campagne.meta_campagne_id
  if (!meta) retour(id, 'erreur')
  const jeton = await jetonMeta(moi)
  if (!jeton) retour(id, 'reconnecter')
  // L'état se relit chez Meta au moment du clic : on ne publie que ce qui est vraiment prêt.
  let verif: ReturnType<typeof verifierPublication>
  try {
    verif = verifierPublication(await lireEtatSurMeta(jeton, meta))
  } catch (e) {
    retour(id, 'publication', e instanceof Error ? e.message : '')
  }
  if (verif.bloquants.length) retour(id, 'publication', verif.bloquants[0])
  const r = await publierSurMeta(jeton, meta, verif)
  await adminClient()
    .from('meta_lectures')
    .insert({ user_id: moi, quoi: 'publication', compte_id: ctx.compte?.id ?? '', etat: r.erreur ? 'erreur' : 'ok', lignes: r.allumes.length, duree_ms: 0, message: r.erreur ? r.erreur.message.slice(0, 400) : '' })
  if (r.erreur) retour(id, 'publication', r.erreur.message)

  const jour = aujourdhui()
  await supabase.from('campagnes').update({ meta_publiee_le: new Date().toISOString(), ...(ctx.campagne.etat === 'alancer' ? { etat: 'encours', lancee_le: jour } : {}) }).eq('id', id)
  await adminClient().from('meta_campagnes').update({ statut: 'ACTIVE', etat: 'ACTIVE' }).eq('user_id', moi).eq('id', meta)
  await notifier(supabase, ctx.client.id, { titre: 'Campagne lancée', detail: `${ctx.campagne.nom}, ${nomBudget(ctx.budget as Parameters<typeof nomBudget>[0])}.`, lien: `/espace/clients/${ctx.client.id}/plan/${ctx.budget.id}` })
  revalidatePath('/', 'layout')
  retour(id, 'publiee')
}

// « Supprimer ce brouillon sur Meta » : seulement s'il n'a jamais été publié. La campagne passe « supprimée » chez Meta
// (avec ses ad sets et ses pubs), puis le plan redevient « à envoyer » : il repart tel qu'il est aujourd'hui.
export async function supprimerBrouillonMeta(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) redirect('/campagnes')
  const ctx = await lireContexteEnvoi(id)
  if (!ctx) redirect('/campagnes')
  const c = ctx.campagne
  if (!c.meta_campagne_id || c.meta_publiee_le) retour(id, 'erreur')
  const jeton = await jetonMeta(moi)
  if (!jeton) retour(id, 'reconnecter')
  try {
    await appelerMeta(c.meta_campagne_id, { status: 'DELETED' }, { jeton, methode: 'POST' })
  } catch (e) {
    // Déjà supprimée chez Meta : on continue ; sinon, rien ne change dans Rubis.
    if (!(e instanceof ErreurMeta && /does not exist|deleted/i.test(e.message))) retour(id, 'refus', e instanceof Error ? e.message : '')
  }
  const adsets = c.adsets.map((s) => s.id)
  await supabase.from('ads').update({ meta_ad_id: null }).in('adset_id', adsets)
  await supabase.from('adsets').update({ meta_adset_id: null }).in('id', adsets)
  await supabase.from('campagnes').update({ meta_campagne_id: null, meta_envoyee_le: null, meta_page_id: null }).eq('id', id)
  revalidatePath(`/clients/${ctx.client.id}/budgets/${ctx.budget.id}`)
  retour(id, 'brouillon_supprime')
}
