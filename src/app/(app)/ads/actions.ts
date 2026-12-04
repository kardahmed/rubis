'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { PLATEFORMES, limiteDe, nomCampagne, objectifCalcule, trimestreDe, trouverObjectif, type Limites } from '@/lib/ads'
import { calculerBudget, nomBudget } from '@/lib/budgets'
import { aujourdhui } from '@/lib/calculs'
import { estIdentifiant, lireBudget, lireCampagne, lireProfil, listerCampagnes, listerComptesPub } from '@/lib/donnees'
import { lireCentimes, saisies, texte, usd } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Budget, Campagne, Etat } from '@/lib/types'

const SESSION = 'Ta session a expiré. Reconnecte-toi, puis réessaie.'
const DATE = /^\d{4}-\d{2}-\d{2}$/
const date = (v: FormDataEntryValue | null) => (DATE.test(String(v ?? '')) ? String(v) : null)

// Nombre à virgule saisi (« 0,0030 »), ou null s'il est vide ou illisible.
const decimal = (v: FormDataEntryValue | null) => {
  const saisi = String(v ?? '')
    .replace(/[\s  ]/g, '')
    .replace(',', '.')
  if (!saisi) return null
  const n = Number(saisi)
  return Number.isFinite(n) ? n : null
}
const cents = (n: number) => Math.round(n * 100) / 100

// ---------- Comptes pub ----------

export async function enregistrerComptePub(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const nom = texte(formData.get('nom'), 60)
  const plateforme = PLATEFORMES.find((p) => p === formData.get('plateforme'))
  const devise = texte(formData.get('devise'), 30) || 'Dollar'
  if (!nom) return { erreur: 'Saisis le nom du compte.', valeurs }
  if (!plateforme) return { erreur: 'Choisis la plateforme du compte.', valeurs }
  // Hors dollar, le compte porte son taux : combien d'unités de sa devise pour 1 dollar.
  let taux: number | null = null
  if (devise.toLowerCase() !== 'dollar') {
    taux = decimal(formData.get('taux_dollar'))
    if (taux === null || taux <= 0) return { erreur: `Saisis combien de ${devise} font 1 dollar.`, valeurs }
    taux = Math.round(taux * 10000) / 10000
  }
  const fiche = { nom, plateforme, devise, taux_dollar: taux, ferme_le: formData.get('ferme') ? (date(formData.get('ferme_le')) ?? aujourdhui()) : null }
  const id = String(formData.get('id') ?? '')
  const { error } = id
    ? estIdentifiant(id)
      ? await supabase.from('comptes_pub').update(fiche).eq('id', id)
      : { error: { code: '' } }
    : await supabase.from('comptes_pub').insert(fiche)
  if (error) return { erreur: error.code === '23505' ? 'Un autre compte porte déjà ce nom.' : 'Le compte n’a pas pu être enregistré. Réessaie.', valeurs }
  revalidatePath('/mes-informations', 'layout')
  redirect('/mes-informations/comptes-pub')
}

// Enregistre les coûts de la période affichés (un champ vidé supprime le coût), et le coût ajouté s'il y en a un.
export async function enregistrerCouts(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const trimestre = String(formData.get('trimestre') ?? '')
  if (!/^\d{4}-T[1-4]$/.test(trimestre)) return { erreur: 'Ce trimestre est introuvable.', valeurs }

  for (const [cle, valeur] of formData.entries()) {
    if (!cle.startsWith('cout-')) continue
    const id = cle.slice(5)
    if (!estIdentifiant(id)) continue
    const cout = decimal(valeur)
    if (String(valeur).trim() === '') {
      const { error } = await supabase.from('couts_periode').delete().eq('id', id)
      if (error) return { erreur: 'Un coût n’a pas pu être supprimé. Réessaie.', valeurs }
    } else {
      if (cout === null || cout <= 0) return { erreur: 'Un coût doit être un nombre au-dessus de zéro.', valeurs }
      const { error } = await supabase.from('couts_periode').update({ cout }).eq('id', id)
      if (error) return { erreur: 'Un coût n’a pas pu être enregistré. Réessaie.', valeurs }
    }
  }

  const compte = String(formData.get('nouveau_compte') ?? '')
  const objectif = String(formData.get('nouveau_objectif') ?? '')
  const saisi = String(formData.get('nouveau_cout') ?? '').trim()
  if (compte || objectif || saisi) {
    const cout = decimal(saisi)
    if (!estIdentifiant(compte) || !trouverObjectif(objectif) || cout === null || cout <= 0)
      return { erreur: 'Pour ajouter un coût, choisis le compte et l’objectif, puis saisis le coût.', valeurs }
    const { error } = await supabase.from('couts_periode').upsert({ compte_id: compte, objectif, trimestre, cout }, { onConflict: 'compte_id,objectif,trimestre' })
    if (error) return { erreur: 'Le coût n’a pas pu être ajouté. Réessaie.', valeurs }
  }
  revalidatePath('/mes-informations', 'layout')
  return { ok: 'Coûts enregistrés.' }
}

// Mes limites par plateforme : un champ vide veut dire « pas de limite ».
export async function enregistrerLimites(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const limite = (v: FormDataEntryValue | null) => {
    const chiffres = String(v ?? '').replace(/[^\d]/g, '')
    return chiffres ? Math.max(1, Math.min(parseInt(chiffres, 10), 1_000_000)) : null
  }
  const limites: Limites = {}
  PLATEFORMES.forEach((p, i) => {
    limites[p] = [limite(formData.get(`adsets-${i}`)), limite(formData.get(`ads-${i}`))]
  })
  // La ligne « Mes informations » existe peut-être pas encore : on la crée au besoin.
  const { error } = await supabase.from('profil').upsert({ user_id: moi, limites_ads: limites }, { onConflict: 'user_id' })
  if (error) return { erreur: 'Les limites n’ont pas pu être enregistrées. Réessaie.', valeurs }
  revalidatePath('/mes-informations', 'layout')
  return { ok: 'Limites enregistrées.' }
}

// ---------- Campagnes ----------

const pagePlan = (b: Pick<Budget, 'id' | 'client_id'>) => `/clients/${b.client_id}/budgets/${b.id}`

// Ce qui reste à répartir sur un budget, en dollars, sans compter une campagne (celle qu'on modifie).
function resteARepartir(budget: Budget, campagnes: Campagne[], sauf?: string) {
  const { dollars } = calculerBudget({ budget: budget.budget, commission_pct: budget.commission_pct, part_pct: budget.part_pct, taux: budget.taux, transaction_pct: budget.transaction_pct })
  return cents(dollars - campagnes.filter((c) => c.id !== sauf).reduce((s, c) => s + c.budget_usd, 0))
}

// Crée une campagne dans un budget, ou la modifie. Son nom se compose tout seul, et son objectif se calcule
// avec le coût de la période du compte choisi.
export async function enregistrerCampagne(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }

  const id = String(formData.get('id') ?? '')
  const ancienne = id ? await lireCampagne(id) : null
  if (id && !ancienne) return { erreur: 'Cette campagne est introuvable.', valeurs }
  const budget = await lireBudget(ancienne?.budget_id ?? String(formData.get('budget_id') ?? ''))
  if (!budget || budget.etat !== 'ouvert') return { erreur: 'Ce budget n’est pas ouvert.', valeurs }
  const lancee = Boolean(ancienne && ancienne.etat !== 'alancer')

  // Une fois la campagne lancée, sa plateforme, son objectif et ses dates ne changent plus.
  const plateforme = lancee ? ancienne!.plateforme : PLATEFORMES.find((p) => p === formData.get('plateforme'))
  const objectif = lancee ? trouverObjectif(ancienne!.objectif) : trouverObjectif(String(formData.get('objectif') ?? ''))
  if (!plateforme) return { erreur: 'Choisis la plateforme.', valeurs }
  if (!objectif) return { erreur: 'Choisis l’objectif.', valeurs }
  const debut = lancee ? ancienne!.debut : date(formData.get('debut'))
  const fin = lancee ? ancienne!.fin : date(formData.get('fin'))
  if (debut && fin && fin < debut) return { erreur: 'La date de fin vient avant la date de début.', valeurs }

  const compte = (await listerComptesPub()).find((c) => c.id === formData.get('compte_id'))
  if (!compte) return { erreur: 'Choisis le compte pub.', valeurs }
  if (compte.plateforme !== plateforme) return { erreur: `Le compte ${compte.nom} est un compte ${compte.plateforme}, pas ${plateforme}.`, valeurs }
  if (compte.ferme_le && compte.id !== ancienne?.compte_id) return { erreur: `Le compte ${compte.nom} est fermé.`, valeurs }

  // Le coût de la période vient de mes réglages, pour ce compte et cet objectif.
  const { data: reglage } = await supabase
    .from('couts_periode')
    .select('cout')
    .eq('compte_id', compte.id)
    .eq('objectif', objectif.nom)
    .eq('trimestre', trimestreDe(aujourdhui()))
    .maybeSingle()
  const cout = reglage ? Number(reglage.cout) : ancienne && ancienne.compte_id === compte.id && ancienne.objectif === objectif.nom ? ancienne.cout : null
  if (!cout) return { erreur: `Règle d’abord ton coût de la période pour ${compte.nom} et « ${objectif.nom} », dans Mes informations.`, valeurs }

  const mode = formData.get('mode') === 'abo' ? 'abo' : 'cbo'
  const campagnes = await listerCampagnes(budget.id)
  // CBO : le budget se saisit sur la campagne. ABO : il se saisit sur chaque ad set, et la campagne fait le total.
  const adsets = ancienne?.adsets ?? []
  const budgetUsd = mode === 'cbo' ? lireCentimes(formData.get('budget_usd')) : cents(adsets.reduce((s, a) => s + (a.budget_usd ?? 0), 0))
  if (mode === 'cbo' && budgetUsd <= 0) return { erreur: 'Saisis le budget pub de la campagne, en dollars.', valeurs }
  const reste = resteARepartir(budget, campagnes, ancienne?.id)
  if (budgetUsd > reste) return { erreur: `Il reste ${usd(Math.max(reste, 0))} à répartir sur ce budget : la campagne ne peut pas dépasser.`, valeurs }

  const ordre = ancienne?.ordre ?? Math.max(0, ...campagnes.map((c) => c.ordre)) + 1
  const fiche = {
    plateforme,
    objectif: objectif.nom,
    zone: texte(formData.get('zone'), 160),
    compte_id: compte.id,
    mode,
    budget_usd: budgetUsd,
    cout,
    cpm: objectif.cpm,
    objectif_calcule: objectifCalcule(budgetUsd, cout, objectif.cpm),
    debut,
    fin,
    nom: lancee ? ancienne!.nom : nomCampagne(nomBudget(budget), budget.date, plateforme, objectif.nom, ordre),
  }
  if (ancienne) {
    const { error } = await supabase.from('campagnes').update(fiche).eq('id', ancienne.id)
    if (error) return { erreur: 'La campagne n’a pas pu être enregistrée. Réessaie.', valeurs }
    // En ABO, chaque ad set garde son budget : son objectif se recalcule avec le coût retenu. En CBO, ils n'en portent pas.
    for (const a of adsets) {
      const maj = mode === 'abo' ? { objectif_calcule: objectifCalcule(a.budget_usd ?? 0, cout, objectif.cpm), budget_usd: a.budget_usd ?? 0 } : { objectif_calcule: null, budget_usd: null }
      await supabase.from('adsets').update(maj).eq('id', a.id)
    }
  } else {
    const { error } = await supabase.from('campagnes').insert({ ...fiche, budget_id: budget.id, ordre })
    if (error) return { erreur: 'La campagne n’a pas pu être créée. Réessaie.', valeurs }
  }
  revalidatePath('/clients', 'layout')
  redirect(pagePlan(budget))
}

// Supprime une campagne qui n'est pas encore lancée, avec ses ad sets et ses ads.
export async function supprimerCampagne(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const campagne = moi ? await lireCampagne(String(formData.get('id') ?? '')) : null
  if (!campagne || campagne.etat !== 'alancer') return
  const budget = await lireBudget(campagne.budget_id)
  await supabase.from('campagnes').delete().eq('id', campagne.id)
  revalidatePath('/clients', 'layout')
  redirect(budget ? pagePlan(budget) : '/clients')
}

// ---------- Ad sets et ads ----------

const pageDetail = (b: Pick<Budget, 'id' | 'client_id'>) => `${pagePlan(b)}/detail`

// Recalcule le budget et l'objectif d'une campagne en ABO : le total de ses ad sets.
async function totaliserAbo(supabase: Awaited<ReturnType<typeof utilisateur>>['supabase'], campagneId: string) {
  const campagne = await lireCampagne(campagneId)
  if (!campagne || campagne.mode !== 'abo') return
  await supabase
    .from('campagnes')
    .update({
      budget_usd: cents(campagne.adsets.reduce((s, a) => s + (a.budget_usd ?? 0), 0)),
      objectif_calcule: campagne.adsets.reduce((s, a) => s + (a.objectif_calcule ?? 0), 0),
    })
    .eq('id', campagne.id)
}

export async function enregistrerAdSet(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const campagne = await lireCampagne(String(formData.get('campagne_id') ?? ''))
  if (!campagne) return { erreur: 'Cette campagne est introuvable.', valeurs }
  const budget = await lireBudget(campagne.budget_id)
  if (!budget) return { erreur: 'Ce budget est introuvable.', valeurs }
  const id = String(formData.get('id') ?? '')
  const ancien = campagne.adsets.find((a) => a.id === id)
  if (id && !ancien) return { erreur: 'Cet ad set est introuvable.', valeurs }

  // Ma limite d'ad sets par campagne, pour cette plateforme.
  if (!ancien) {
    const [max] = limiteDe((await lireProfil()).limites_ads, campagne.plateforme)
    if (max !== null && campagne.adsets.length >= max) return { erreur: `Cette campagne a déjà ${campagne.adsets.length} ad sets : c’est ta limite pour ${campagne.plateforme}.`, valeurs }
  }

  let budgetUsd: number | null = null
  let objectif: number | null = null
  if (campagne.mode === 'abo') {
    budgetUsd = lireCentimes(formData.get('budget_usd'))
    if (budgetUsd <= 0) return { erreur: 'Saisis le budget de l’ad set, en dollars.', valeurs }
    const autres = cents(campagne.adsets.filter((a) => a.id !== ancien?.id).reduce((s, a) => s + (a.budget_usd ?? 0), 0))
    const reste = cents(resteARepartir(budget, await listerCampagnes(budget.id), campagne.id) - autres)
    if (budgetUsd > reste) return { erreur: `Il reste ${usd(Math.max(reste, 0))} à répartir sur ce budget : l’ad set ne peut pas dépasser.`, valeurs }
    objectif = objectifCalcule(budgetUsd, campagne.cout, campagne.cpm)
  }
  const fiche = { ciblage: texte(formData.get('ciblage'), 200), budget_usd: budgetUsd, objectif_calcule: objectif }
  const { error } = ancien
    ? await supabase.from('adsets').update(fiche).eq('id', ancien.id)
    : await supabase.from('adsets').insert({ ...fiche, campagne_id: campagne.id, ordre: Math.max(0, ...campagne.adsets.map((a) => a.ordre)) + 1 })
  if (error) return { erreur: 'L’ad set n’a pas pu être enregistré. Réessaie.', valeurs }
  await totaliserAbo(supabase, campagne.id)
  revalidatePath('/clients', 'layout')
  redirect(pageDetail(budget))
}

export async function enregistrerAd(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const campagne = await lireCampagne(String(formData.get('campagne_id') ?? ''))
  const adset = campagne?.adsets.find((a) => a.id === formData.get('adset_id'))
  if (!campagne || !adset) return { erreur: 'Choisis l’ad set de cet ad.', valeurs }
  const budget = await lireBudget(campagne.budget_id)
  if (!budget) return { erreur: 'Ce budget est introuvable.', valeurs }
  const id = String(formData.get('id') ?? '')
  const ancien = campagne.adsets.flatMap((a) => a.ads).find((a) => a.id === id)
  if (id && !ancien) return { erreur: 'Cet ad est introuvable.', valeurs }

  // Ma limite d'ads par ad set, pour cette plateforme.
  if (!ancien || ancien.adset_id !== adset.id) {
    const [, max] = limiteDe((await lireProfil()).limites_ads, campagne.plateforme)
    if (max !== null && adset.ads.length >= max) return { erreur: `Cet ad set a déjà ${adset.ads.length} ads : c’est ta limite pour ${campagne.plateforme}.`, valeurs }
  }

  const type = (['site', 'whatsapp', 'autre', 'aucun'] as const).find((t) => t === formData.get('lien_type')) ?? 'aucun'
  const url = type === 'aucun' ? '' : texte(formData.get('lien_url'), 500)
  if (type !== 'aucun' && !/^https?:\/\/\S+$/i.test(url)) return { erreur: 'Saisis le lien de destination, avec https:// au début.', valeurs }
  const drive = texte(formData.get('drive_url'), 500)
  if (drive && !/^https?:\/\/\S+$/i.test(drive)) return { erreur: 'Le lien du créatif dans Drive doit commencer par https://.', valeurs }
  const creatif = (['afournir', 'recu', 'valide'] as const).find((c) => c === formData.get('creatif')) ?? 'afournir'
  // Un créatif ne peut pas être reçu ni validé sans son dossier.
  if (creatif !== 'afournir' && !drive) return { erreur: 'Ajoute le lien du créatif dans Drive avant de le marquer reçu ou validé.', valeurs }

  const fiche = { lien_type: type, lien_url: url, drive_url: drive, creatif }
  const { error } =
    ancien && ancien.adset_id === adset.id
      ? await supabase.from('ads').update(fiche).eq('id', ancien.id)
      : ancien
        ? await supabase.from('ads').update({ ...fiche, adset_id: adset.id, ordre: Math.max(0, ...adset.ads.map((a) => a.ordre)) + 1 }).eq('id', ancien.id)
        : await supabase.from('ads').insert({ ...fiche, adset_id: adset.id, ordre: Math.max(0, ...adset.ads.map((a) => a.ordre)) + 1 })
  if (error) return { erreur: 'L’ad n’a pas pu être enregistré. Réessaie.', valeurs }
  revalidatePath('/clients', 'layout')
  redirect(pageDetail(budget))
}

// Supprime un ad set (avec ses ads) ou un ad, tant que la campagne n'est pas lancée.
export async function supprimerDuPlan(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const campagne = moi ? await lireCampagne(String(formData.get('campagne_id') ?? '')) : null
  if (!campagne || campagne.etat !== 'alancer') return
  const budget = await lireBudget(campagne.budget_id)
  const adset = String(formData.get('adset_id') ?? '')
  const ad = String(formData.get('ad_id') ?? '')
  if (estIdentifiant(ad) && campagne.adsets.some((a) => a.ads.some((x) => x.id === ad))) await supabase.from('ads').delete().eq('id', ad)
  else if (estIdentifiant(adset) && campagne.adsets.some((a) => a.id === adset)) await supabase.from('adsets').delete().eq('id', adset)
  await totaliserAbo(supabase, campagne.id)
  revalidatePath('/clients', 'layout')
  redirect(budget ? pageDetail(budget) : '/clients')
}
