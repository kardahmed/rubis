'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { aujourdhui } from '@/lib/calculs'
import { nomBudget } from '@/lib/budgets'
import { estIdentifiant } from '@/lib/donnees'
import { adsAEnvoyerTiktok, lireContexteEnvoiTiktok, type ContexteEnvoiTiktok } from '@/lib/donnees-envoi-tiktok'
import { jetonTiktok, noterTiktok } from '@/lib/donnees-tiktok'
import { notifier } from '@/lib/notifier'
import { adminClient } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'
import { ErreurTiktok } from '@/lib/tiktok-api'
import {
  creesParRubis,
  creerAdGroupsTiktok,
  creerPubsTiktok,
  envoyerCampagneTiktok,
  formeIdentite,
  lireEnchereTiktok,
  lireEtatSurTiktok,
  listerIdentitesTiktok,
  minimumJourTiktok,
  preparerEnvoiTiktok,
  publierSurTiktok,
  reglageTiktok,
  supprimerCampagneTiktok,
  verifierPublicationTiktok,
  type AdTiktokAEnvoyer,
  type EnchereTiktok,
  type IdentiteChoisie,
  type IdentiteTiktok,
  type PreparationTiktok,
  type ReglageTiktok,
} from '@/lib/tiktok-envoi'

// L'envoi d'une campagne du plan à TikTok, comme à Meta : créer en brouillon, compléter, publier, supprimer le brouillon.
// Chaque bouton est ma confirmation. Tout se revérifie ici : rien de ce que le formulaire envoie n'est cru sur parole.

const CATEGORIES = ['', 'HOUSING', 'EMPLOYMENT', 'CREDIT']
const texteErreur = (e: unknown) => (e instanceof Error ? e.message : '')

// Retour sur la page d'envoi, avec ce qui vient de se passer (et la réponse de TikTok s'il y en a une).
function retour(id: string, etat: string, message = ''): never {
  const page = `/campagnes/envoyer-tiktok/${id}`
  revalidatePath(page)
  redirect(`${page}?etat=${etat}${message ? `&message=${encodeURIComponent(message.length > 700 ? `${message.slice(0, 700).replace(/\s+\S*$/, '')}…` : message)}` : ''}`)
}

const montant = (v: FormDataEntryValue | null) => {
  const s = String(v ?? '').replace(/[\s  ]/g, '').replace(',', '.')
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : 0
}

// Le compte TikTok choisi (« genre|identifiant »), retrouvé dans la liste que TikTok rend à l'instant. Un compte déjà
// rattaché à un autre client ne se choisit pas.
async function identiteDuFormulaire(jeton: string, ctx: ContexteEnvoiTiktok, valeur: string): Promise<IdentiteTiktok | null> {
  if (!ctx.compte) return null
  const [genre, id = ''] = valeur.split('|')
  if (!formeIdentite(id) || ctx.autresClients.has(id)) return null
  const liste = await listerIdentitesTiktok(jeton, ctx.compte.id, ctx.compte.bc_id).catch(() => [])
  return liste.find((x) => x.genre === genre && x.id === id && x.video) ?? null
}

// Le compte TikTok choisi se rattache à ce client s'il était libre ; son nom et sa photo se rafraîchissent.
async function rattacherIdentite(moi: string, ctx: ContexteEnvoiTiktok, x: IdentiteTiktok) {
  if (!ctx.compte) return
  const { supabase } = await utilisateur()
  const ligne = { nom: x.nom, photo: x.photo, bc_id: x.bc, vue_le: new Date().toISOString() }
  if (ctx.duClient.some((y) => y.id === x.id)) await supabase.from('tiktok_identites').update(ligne).eq('compte_id', ctx.compte.id).eq('id', x.id)
  else await supabase.from('tiktok_identites').upsert({ user_id: moi, compte_id: ctx.compte.id, id: x.id, genre: x.genre, client_id: ctx.client.id, ...ligne }, { onConflict: 'user_id,compte_id,id' })
}

// Crée les pubs et relie chacune à son ad du plan. Rend la raison du premier ad qui n'a pas pu être créé.
async function pubsVersTiktok(moi: string, jeton: string, compte: string, reglage: ReglageTiktok | null, identite: IdentiteChoisie, ads: AdTiktokAEnvoyer[]) {
  if (ads.length === 0) return null
  const { supabase } = await utilisateur()
  const debut = new Date().toISOString()
  const r = await creerPubsTiktok(jeton, compte, reglage, identite, ads, moi)
  for (const x of r.creees) await supabase.from('ads').update({ tiktok_ad_id: x.tiktok }).eq('id', x.ad).is('tiktok_ad_id', null)
  if (r.ratees.length) await noterTiktok(moi, 'pubs', compte, debut, r.ratees.map((x) => `${x.nom} : ${x.raison}`).join(' | '), r.creees.length)
  return r.ratees.length ? `${r.ratees.length > 1 ? `${r.ratees.length} pubs pas créées. ` : ''}${r.ratees[0].nom} : ${r.ratees[0].raison}` : null
}

// « Créer en brouillon sur TikTok » : la campagne et ses ad sets y sont créés éteints, puis les pubs.
export async function envoyerATiktok(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) redirect('/campagnes')
  const ctx = await lireContexteEnvoiTiktok(id)
  if (!ctx) redirect('/campagnes')
  const { campagne: c, compte } = ctx
  if (c.plateforme !== 'TikTok' || c.tiktok_campagne_id || c.tiktok_envoyee_le) retour(id, 'deja')
  if (!compte) retour(id, 'compte')
  const jeton = await jetonTiktok(moi)
  if (!jeton) retour(id, 'reconnecter')
  let prep: PreparationTiktok
  try {
    prep = await preparerEnvoiTiktok(jeton, compte.id, c)
  } catch (e) {
    retour(id, 'refus', texteErreur(e))
  }
  if (prep.bloquants.length) retour(id, 'bloque')

  // Le compte TikTok parle au nom des pubs : il est toujours demandé.
  const identite = await identiteDuFormulaire(jeton, ctx, String(formData.get('identite') ?? ''))
  if (!identite) retour(id, 'identite')
  const categorie = String(formData.get('categorie') ?? '')
  if (!CATEGORIES.includes(categorie)) retour(id, 'erreur')
  const budget = montant(formData.get('budget_campagne'))
  if (budget <= 0) retour(id, 'budget')
  const minimum = minimumJourTiktok(compte.devise, ctx.valeur)
  if (minimum !== null && budget < minimum) retour(id, 'minimum', `Au moins ${minimum} ${compte.devise} par jour.`)
  // La stratégie d'enchère : un coût par résultat cible demande son montant.
  const strategie = String(formData.get('strategie') ?? '')
  const enchere: EnchereTiktok = strategie === 'BID_TYPE_CUSTOM' ? { strategie: 'BID_TYPE_CUSTOM', montant: montant(formData.get('enchere_montant')) } : { strategie: 'BID_TYPE_NO_BID' }
  if (enchere.strategie === 'BID_TYPE_CUSTOM' && !enchere.montant) retour(id, 'enchere')
  await supabase.from('campagnes').update({ enchere }).eq('id', id)

  // Un seul envoi, même si le bouton est cliqué deux fois : la campagne est marquée avant d'appeler TikTok.
  const { data: pris } = await supabase.from('campagnes').update({ tiktok_envoyee_le: new Date().toISOString() }).eq('id', id).is('tiktok_envoyee_le', null).is('tiktok_campagne_id', null).select('id')
  if (!pris?.length) retour(id, 'deja')

  const debut = new Date().toISOString()
  let r: Awaited<ReturnType<typeof envoyerCampagneTiktok>> | null = null
  try {
    r = await envoyerCampagneTiktok(jeton, c.nom, prep, { compte: compte.id, budget, categorie, debut: c.debut, enchere })
  } catch (e) {
    // Rien n'est resté chez TikTok (une campagne sans ad set est retirée aussitôt) : la campagne peut être renvoyée.
    await supabase.from('campagnes').update({ tiktok_envoyee_le: null }).eq('id', id)
    await noterTiktok(moi, 'envoi', compte.id, debut, e)
    retour(id, 'refus', texteErreur(e))
  }
  if (!r) retour(id, 'erreur')

  // La campagne créée est reliée tout de suite à ce bon de commande, avec le compte TikTok de ses pubs, et ses ad sets aussi.
  await rattacherIdentite(moi, ctx, identite)
  await supabase.from('campagnes').update({ tiktok_campagne_id: r.campagne, tiktok_identite: identite.id, tiktok_identite_genre: identite.genre, tiktok_identite_bc: identite.bc || null }).eq('id', id)
  for (const g of r.adgroups) await supabase.from('adsets').update({ tiktok_adgroup_id: g.tiktok }).eq('id', g.id)
  // Elle se range avec les campagnes de TikTok sans attendre la lecture suivante, qui la complétera.
  await adminClient()
    .from('tiktok_campagnes')
    .upsert(
      { user_id: moi, id: r.campagne, compte_id: compte.id, nom: c.nom, objectif: prep.reglage?.objectif ?? '', etat: 'DISABLE', statut: 'CAMPAIGN_STATUS_DISABLE', budget, mode_budget: 'BUDGET_MODE_DAY', cree_le: new Date().toISOString() },
      { onConflict: 'user_id,id', ignoreDuplicates: true },
    )
  revalidatePath('/campagnes')
  revalidatePath(`/clients/${ctx.client.id}/budgets/${ctx.budget.id}`)
  if (r.erreur) {
    await noterTiktok(moi, 'envoi', compte.id, debut, r.erreur)
    retour(id, 'partiel', r.erreur.message)
  }

  // Puis les pubs, éteintes aussi : la vidéo de Drive et le texte de chaque ad.
  const sets = new Map(r.adgroups.map((x) => [x.id, x.tiktok]))
  const ads = adsAEnvoyerTiktok({ ...c, adsets: c.adsets.map((s) => ({ ...s, tiktok_adgroup_id: sets.get(s.id) ?? null })) })
  const raison = await pubsVersTiktok(moi, jeton, compte.id, prep.reglage, identite, ads)
  revalidatePath(`/clients/${ctx.client.id}/budgets/${ctx.budget.id}`)
  if (raison) retour(id, 'pubs', raison)
  retour(id, 'envoye')
}

// Le compte TikTok des pubs d'une campagne déjà envoyée ; à défaut (envoi sans pubs), celui choisi dans le formulaire.
async function identiteDeLaCampagne(moi: string, jeton: string, ctx: ContexteEnvoiTiktok, formData: FormData): Promise<IdentiteChoisie | null> {
  const c = ctx.campagne
  if (c.tiktok_identite && c.tiktok_identite_genre) return { id: c.tiktok_identite, genre: c.tiktok_identite_genre, bc: c.tiktok_identite_bc ?? '' }
  const x = await identiteDuFormulaire(jeton, ctx, String(formData.get('identite') ?? ''))
  if (!x) return null
  await rattacherIdentite(moi, ctx, x)
  const { supabase } = await utilisateur()
  await supabase.from('campagnes').update({ tiktok_identite: x.id, tiktok_identite_genre: x.genre, tiktok_identite_bc: x.bc || null }).eq('id', c.id)
  return x
}

// « Créer les pubs sur TikTok » : les ads du plan pas encore sur TikTok (ajoutés après l'envoi, ou ratés la première fois).
export async function creerPubsATiktok(formData: FormData) {
  const { id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) redirect('/campagnes')
  const ctx = await lireContexteEnvoiTiktok(id)
  if (!ctx) redirect('/campagnes')
  const c = ctx.campagne
  if (!c.tiktok_campagne_id || !c.tiktok_envoyee_le || !ctx.compte) retour(id, 'erreur')
  const jeton = await jetonTiktok(moi)
  if (!jeton) retour(id, 'reconnecter')
  const identite = await identiteDeLaCampagne(moi, jeton, ctx, formData)
  if (!identite) retour(id, 'identite')
  const raison = await pubsVersTiktok(moi, jeton, ctx.compte.id, reglageTiktok(c.objectif, c.lieu ?? ''), identite, adsAEnvoyerTiktok(c))
  revalidatePath(`/clients/${ctx.client.id}/budgets/${ctx.budget.id}`)
  if (raison) retour(id, 'pubs', raison)
  retour(id, 'pubs_ok')
}

// « Créer les ad sets et leurs pubs sur TikTok » : les ad sets du plan que TikTok avait refusés à l'envoi.
export async function creerAdGroupsATiktok(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) redirect('/campagnes')
  const ctx = await lireContexteEnvoiTiktok(id)
  if (!ctx) redirect('/campagnes')
  const { campagne: c, compte } = ctx
  if (!c.tiktok_campagne_id || !c.tiktok_envoyee_le || !compte) retour(id, 'erreur')
  const manquants = c.adsets.filter((s) => !s.tiktok_adgroup_id).map((s) => s.id)
  if (manquants.length === 0) retour(id, 'pubs_ok')
  const jeton = await jetonTiktok(moi)
  if (!jeton) retour(id, 'reconnecter')
  let prep: PreparationTiktok
  try {
    prep = await preparerEnvoiTiktok(jeton, compte.id, c)
  } catch (e) {
    retour(id, 'refus', texteErreur(e))
  }
  if (!prep.reglage || prep.bloquants.length) retour(id, 'bloque')
  const identite = await identiteDeLaCampagne(moi, jeton, ctx, formData)
  if (!identite) retour(id, 'identite')
  const debut = new Date().toISOString()
  const r = await creerAdGroupsTiktok(jeton, compte.id, c.tiktok_campagne_id, prep.adsets, prep.reglage, c.debut, lireEnchereTiktok(c.enchere), manquants)
  for (const x of r.adgroups) await supabase.from('adsets').update({ tiktok_adgroup_id: x.tiktok }).eq('id', x.id)
  revalidatePath(`/clients/${ctx.client.id}/budgets/${ctx.budget.id}`)
  if (r.erreur) {
    await noterTiktok(moi, 'envoi', compte.id, debut, r.erreur)
    retour(id, 'partiel', r.erreur.message)
  }
  const sets = new Map(r.adgroups.map((x) => [x.id, x.tiktok]))
  const ads = adsAEnvoyerTiktok({ ...c, adsets: c.adsets.map((s) => ({ ...s, tiktok_adgroup_id: s.tiktok_adgroup_id ?? sets.get(s.id) ?? null })) })
  const raison = await pubsVersTiktok(moi, jeton, compte.id, prep.reglage, identite, ads)
  if (raison) retour(id, 'pubs', raison)
  retour(id, 'envoye')
}

// « Publier sur TikTok » : les pubs, les ad sets puis la campagne passent en diffusion. La campagne du plan passe
// « En cours », et le client la voit dans son espace.
export async function publierATiktok(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) redirect('/campagnes')
  const ctx = await lireContexteEnvoiTiktok(id)
  if (!ctx) redirect('/campagnes')
  const { campagne: c, compte } = ctx
  const tiktok = c.tiktok_campagne_id
  if (!tiktok || !c.tiktok_envoyee_le || !compte) retour(id, 'erreur')
  const jeton = await jetonTiktok(moi)
  if (!jeton) retour(id, 'reconnecter')
  // L'état se relit chez TikTok au moment du clic : on ne publie que ce qui est vraiment prêt.
  let verif: ReturnType<typeof verifierPublicationTiktok>
  try {
    verif = verifierPublicationTiktok(await lireEtatSurTiktok(jeton, compte.id, tiktok, creesParRubis(c)))
  } catch (e) {
    retour(id, 'publication', texteErreur(e))
  }
  if (verif.bloquants.length) retour(id, 'publication', verif.bloquants[0])
  const debut = new Date().toISOString()
  const r = await publierSurTiktok(jeton, compte.id, tiktok, verif)
  if (r.erreur) {
    await noterTiktok(moi, 'publication', compte.id, debut, r.erreur, r.allumes.length)
    retour(id, 'publication', r.erreur.message)
  }

  const premiere = !c.tiktok_publiee_le
  await supabase.from('campagnes').update({ tiktok_publiee_le: c.tiktok_publiee_le ?? new Date().toISOString(), ...(c.etat === 'alancer' ? { etat: 'encours', lancee_le: aujourdhui() } : {}) }).eq('id', id)
  await adminClient().from('tiktok_campagnes').update({ etat: 'ENABLE', statut: 'CAMPAIGN_STATUS_ENABLE' }).eq('user_id', moi).eq('id', tiktok)
  if (premiere) await notifier(supabase, ctx.client.id, { titre: 'Campagne lancée', detail: `${c.nom}, ${nomBudget(ctx.budget as Parameters<typeof nomBudget>[0])}.`, lien: `/espace/clients/${ctx.client.id}/plan/${ctx.budget.id}` })
  revalidatePath('/', 'layout')
  retour(id, 'publiee')
}

// « Supprimer ce brouillon sur TikTok » : seulement s'il n'a jamais été publié. La campagne passe « supprimée » chez TikTok
// (avec ses ad sets et ses pubs), puis le plan redevient « à envoyer » : il repart tel qu'il est aujourd'hui.
export async function supprimerBrouillonTiktok(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) redirect('/campagnes')
  const ctx = await lireContexteEnvoiTiktok(id)
  if (!ctx) redirect('/campagnes')
  const { campagne: c, compte } = ctx
  const tiktok = c.tiktok_campagne_id
  if (!tiktok || !c.tiktok_envoyee_le || c.tiktok_publiee_le || !compte) retour(id, 'erreur')
  const jeton = await jetonTiktok(moi)
  if (!jeton) retour(id, 'reconnecter')
  try {
    await supprimerCampagneTiktok(jeton, compte.id, tiktok)
  } catch (e) {
    // Déjà supprimée chez TikTok : on continue ; sinon, rien ne change dans Rubis.
    if (!(e instanceof ErreurTiktok && /not exist|deleted|does not belong/i.test(e.message))) {
      await noterTiktok(moi, 'suppression', compte.id, new Date().toISOString(), e)
      retour(id, 'refus', texteErreur(e))
    }
  }
  const adsets = c.adsets.map((s) => s.id)
  await supabase.from('ads').update({ tiktok_ad_id: null }).in('adset_id', adsets)
  await supabase.from('adsets').update({ tiktok_adgroup_id: null }).in('id', adsets)
  await supabase.from('campagnes').update({ tiktok_campagne_id: null, tiktok_envoyee_le: null, tiktok_identite: null, tiktok_identite_genre: null, tiktok_identite_bc: null }).eq('id', id)
  await adminClient().from('tiktok_campagnes').update({ etat: 'DELETE', statut: 'CAMPAIGN_STATUS_DELETE' }).eq('user_id', moi).eq('id', tiktok)
  revalidatePath(`/clients/${ctx.client.id}/budgets/${ctx.budget.id}`)
  retour(id, 'brouillon_supprime')
}
