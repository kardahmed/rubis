'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { PLATEFORMES, depenseDe, ecrireZone, lireZone, limiteDe, nomCampagne, objectifCalcule, trimestreDe, trouverObjectif, type Limites } from '@/lib/ads'
import { calculerBudget, nomBudget } from '@/lib/budgets'
import { aujourdhui } from '@/lib/calculs'
import { estIdentifiant, lireBudget, lireCampagne, lirePlanRecu, lireProfil, listerCampagnes, listerCampagnesDuCompte, listerComptesPub } from '@/lib/donnees'
import { da, lireCentimes, lireMontant, saisies, texte, usd } from '@/lib/format'
import { GENRES, lireAudience, resumeAudience, type AudienceMeta, type PlacementsMeta } from '@/lib/meta'
import { MOTIFS_REFUS, calculCampagne, lirePlan, typeDeLien } from '@/lib/plan-agence'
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
  if (ancienne?.etat === 'terminee') return { erreur: 'Cette campagne est terminée : elle ne se modifie plus.', valeurs }
  const lancee = Boolean(ancienne && ancienne.etat !== 'alancer')

  // Une fois la campagne lancée, sa plateforme, son objectif, ses dates, son compte et son coût ne changent plus.
  const plateforme = lancee ? ancienne!.plateforme : PLATEFORMES.find((p) => p === formData.get('plateforme'))
  const objectif = lancee ? trouverObjectif(ancienne!.objectif) : trouverObjectif(String(formData.get('objectif') ?? ''))
  if (!plateforme) return { erreur: 'Choisis la plateforme.', valeurs }
  if (!objectif) return { erreur: 'Choisis l’objectif.', valeurs }
  const debut = lancee ? ancienne!.debut : date(formData.get('debut'))
  const fin = lancee ? ancienne!.fin : date(formData.get('fin'))
  if (debut && fin && fin < debut) return { erreur: 'La date de fin vient avant la date de début.', valeurs }

  const compte = (await listerComptesPub()).find((c) => c.id === (lancee ? ancienne!.compte_id : formData.get('compte_id')))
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
  // Le coût prévu saisi dans la fenêtre (il varie d'un produit et d'une niche à l'autre) ; à défaut, mon coût de la période.
  const saisi = decimal(formData.get('cout') ?? '')
  const cout = lancee ? ancienne!.cout : saisi && saisi > 0 ? saisi : reglage ? Number(reglage.cout) : null
  if (!cout) return { erreur: 'Saisis le coût prévu de cette campagne.', valeurs }

  const mode = formData.get('mode') === 'abo' ? 'abo' : 'cbo'
  const campagnes = await listerCampagnes(budget.id)
  // CBO : le budget se saisit sur la campagne. ABO : il se saisit sur chaque ad set, et la campagne fait le total.
  const adsets = ancienne?.adsets ?? []
  const budgetUsd = mode === 'cbo' ? lireCentimes(formData.get('budget_usd')) : cents(adsets.reduce((s, a) => s + (a.budget_usd ?? 0), 0))
  if (mode === 'cbo' && budgetUsd <= 0) return { erreur: 'Saisis le budget pub de la campagne, en dollars.', valeurs }
  const reste = resteARepartir(budget, campagnes, ancienne?.id)
  if (budgetUsd > reste) return { erreur: `Il reste ${usd(Math.max(reste, 0))} à répartir sur ce budget : la campagne ne peut pas dépasser.`, valeurs }
  // Le budget d'une campagne lancée ne descend jamais sous ce qu'elle a déjà dépensé.
  if (lancee && mode === 'cbo' && budgetUsd < depenseDe(ancienne!)) return { erreur: `Cette campagne a déjà dépensé ${usd(depenseDe(ancienne!))} : son budget ne peut pas descendre dessous.`, valeurs }

  const ordre = ancienne?.ordre ?? Math.max(0, ...campagnes.map((c) => c.ordre)) + 1
  const fiche = {
    plateforme,
    objectif: objectif.nom,
    zone: texte(formData.get('zone'), 600),
    compte_id: compte.id,
    mode,
    budget_usd: budgetUsd,
    cout,
    cpm: objectif.cpm,
    objectif_calcule: objectifCalcule(budgetUsd, cout, objectif.cpm),
    debut,
    fin,
    // La date du nom est celle où la campagne a été ajoutée au plan : elle ne change plus ensuite.
    nom: lancee ? ancienne!.nom : nomCampagne(nomBudget(budget), ancienne?.nom.split('_')[1] ?? aujourdhui(), plateforme, objectif.nom, ordre),
  }
  // Le lieu de conversion s'écrit s'il est choisi. Tant que la base n'a pas sa colonne « lieu », la campagne s'enregistre sans.
  const lieu = lancee ? (ancienne!.lieu ?? '') : texte(formData.get('lieu'), 80)
  const enregistrer = async (ecrire: (f: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }>) => {
    const r = await ecrire({ ...fiche, lieu })
    return r.error && /lieu/.test(r.error.message) ? ecrire(fiche) : r
  }
  if (ancienne) {
    const { error } = await enregistrer((f) => supabase.from('campagnes').update(f).eq('id', ancienne.id))
    if (error) return { erreur: 'La campagne n’a pas pu être enregistrée. Réessaie.', valeurs }
    // En ABO, chaque ad set garde son budget : son objectif se recalcule avec le coût retenu. En CBO, ils n'en portent pas.
    for (const a of adsets) {
      const maj = mode === 'abo' ? { objectif_calcule: objectifCalcule(a.budget_usd ?? 0, cout, objectif.cpm), budget_usd: a.budget_usd ?? 0 } : { objectif_calcule: null, budget_usd: null }
      await supabase.from('adsets').update(maj).eq('id', a.id)
    }
  } else {
    const { error } = await enregistrer((f) => supabase.from('campagnes').insert({ ...f, budget_id: budget.id, ordre }))
    if (error) return { erreur: 'La campagne n’a pas pu être créée. Réessaie.', valeurs }
    const demande = String(formData.get('demande_id') ?? '')
    if (estIdentifiant(demande)) {
      const { data: creee } = await supabase.from('campagnes').select('id').eq('budget_id', budget.id).eq('ordre', ordre).maybeSingle()
      await supabase.from('demandes').update({ etat: 'preparee', traitee_le: aujourdhui(), campagne_id: creee?.id ?? null }).eq('id', demande).eq('client_id', budget.client_id)
    }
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
  // Meta : l'audience et les placements du Gestionnaire de publicités ; le ciblage écrit en une ligne en découle.
  let meta: { audience: AudienceMeta; placements: PlacementsMeta } | null = null
  if (campagne.plateforme === 'Meta') {
    const liste = (n: string) => {
      try {
        const v = JSON.parse(String(formData.get(n) ?? '[]'))
        return Array.isArray(v) ? v.map((x) => texte(String(x), 80)).filter(Boolean).slice(0, 30) : []
      } catch {
        return []
      }
    }
    const entier = (n: string, min: number, max: number, defaut: number) => {
      const v = Number(formData.get(n))
      return Number.isInteger(v) && v >= min && v <= max ? v : defaut
    }
    const genre = GENRES.find(([g]) => g === formData.get('genre'))?.[0] ?? 'tous'
    const audience: AudienceMeta = {
      advantage: formData.get('advantage') === 'on',
      lieux: texte(formData.get('lieux'), 600),
      age_min: entier('age_min', 18, 25, 18),
      langues: liste('langues'),
      exclues: liste('exclues'),
      age_de: entier('age_de', 18, 65, 18),
      age_a: entier('age_a', 18, 65, 65),
      genre,
      interets: liste('interets'),
      audiences: liste('audiences'),
    }
    if (!lireZone(audience.lieux).inclus.length) return { erreur: 'Choisis au moins un lieu à inclure.', valeurs }
    if (audience.age_a < audience.age_de) return { erreur: 'L’âge « à » doit venir après l’âge « de ».', valeurs }
    const manuels = formData.get('placements_mode') === 'manuels'
    const choisis = formData.getAll('placement').map((x) => texte(String(x), 80)).filter(Boolean)
    if (manuels && !choisis.length) return { erreur: 'Coche au moins un placement, ou choisis « Placements Advantage+ ».', valeurs }
    meta = { audience, placements: { mode: manuels ? 'manuels' : 'advantage', choisis: manuels ? choisis : [] } }
  }
  const fiche = { ciblage: meta ? resumeAudience(meta.audience) : texte(formData.get('ciblage'), 200), budget_usd: budgetUsd, objectif_calcule: objectif, ...(meta ?? {}) }
  const { error } = ancien
    ? await supabase.from('adsets').update(fiche).eq('id', ancien.id)
    : await supabase.from('adsets').insert({ ...fiche, campagne_id: campagne.id, ordre: Math.max(0, ...campagne.adsets.map((a) => a.ordre)) + 1 })
  if (error) return { erreur: 'L’ad set n’a pas pu être enregistré. Réessaie.', valeurs }
  await totaliserAbo(supabase, campagne.id)
  // La zone de la campagne reprend les lieux de ses ad sets : c'est elle qui s'affiche dans les listes.
  if (meta) {
    const { data: tous } = await supabase.from('adsets').select('audience').eq('campagne_id', campagne.id)
    const zones = ((tous ?? []) as { audience: unknown }[]).map((x) => lireZone(lireAudience(x.audience).lieux))
    const zone = ecrireZone([...new Set(zones.flatMap((z) => z.inclus))], [...new Set(zones.flatMap((z) => z.exclus))])
    if (zone) await supabase.from('campagnes').update({ zone: zone.slice(0, 600) }).eq('id', campagne.id)
  }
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

// ---------- Vie d'une campagne : lancer, mettre en pause, reprendre, arrêter ----------

// Une campagne arrêtée ne garde que ce qu'elle a dépensé : son budget descend au dépensé, et son objectif se recalcule dessus.
// Ce qu'elle n'a pas dépensé redevient « à répartir » sur le budget.
async function ajusterTerminee(supabase: Awaited<ReturnType<typeof utilisateur>>['supabase'], c: Campagne) {
  if (c.mode === 'abo')
    for (const a of c.adsets) {
      const d = cents(a.ads.reduce((s, x) => s + x.depense_usd, 0))
      await supabase.from('adsets').update({ budget_usd: d, objectif_calcule: objectifCalcule(d, c.cout, c.cpm) }).eq('id', a.id)
    }
  const depense = depenseDe(c)
  return supabase.from('campagnes').update({ budget_usd: depense, objectif_calcule: objectifCalcule(depense, c.cout, c.cpm) }).eq('id', c.id)
}

export async function agirSurCampagne(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const campagne = await lireCampagne(String(formData.get('id') ?? ''))
  if (!campagne) return { erreur: 'Cette campagne est introuvable.' }
  const budget = await lireBudget(campagne.budget_id)
  if (!budget) return { erreur: 'Ce budget est introuvable.' }
  const action = String(formData.get('action') ?? '')
  const jour = aujourdhui()
  let maj: Record<string, string> | null = null
  if (action === 'lancer' && campagne.etat === 'alancer') {
    const ads = campagne.adsets.flatMap((a) => a.ads)
    if (ads.length === 0) return { erreur: 'Ajoute au moins un ad set et un ad avant de lancer la campagne.' }
    if (campagne.adsets.some((a) => a.ads.length === 0)) return { erreur: 'Un ad set n’a pas d’ad : ajoute-lui un ad, ou supprime-le.' }
    // Une campagne ne se lance pas sans créatif validé.
    if (ads.some((a) => a.creatif !== 'valide')) return { erreur: 'Une campagne ne se lance pas sans créatif validé : valide le créatif de chaque ad.' }
    if (!campagne.debut || !campagne.fin) return { erreur: 'Fixe la date de début et la date de fin dans le plan média avant de lancer.' }
    if (campagne.budget_usd <= 0) return { erreur: 'Cette campagne n’a pas encore de budget.' }
    const compte = (await listerComptesPub()).find((c) => c.id === campagne.compte_id)
    if (!compte || compte.ferme_le) return { erreur: 'Le compte pub de cette campagne est fermé : choisis-en un autre dans le plan média.' }
    maj = { etat: 'encours', lancee_le: jour }
  } else if (action === 'pause' && campagne.etat === 'encours') maj = { etat: 'pause' }
  else if (action === 'reprendre' && campagne.etat === 'pause') maj = { etat: 'encours' }
  else if (action === 'arreter' && (campagne.etat === 'encours' || campagne.etat === 'pause'))
    maj = { etat: 'terminee', arretee_le: jour, fin: campagne.debut && campagne.debut > jour ? campagne.debut : jour }
  if (!maj) return { erreur: 'Cette action n’est pas possible dans l’état actuel de la campagne.' }
  const { error } = await supabase.from('campagnes').update(maj).eq('id', campagne.id)
  if (error) return { erreur: 'L’action n’a pas pu être faite. Réessaie.' }
  if (action === 'arreter') await ajusterTerminee(supabase, campagne)
  revalidatePath('/', 'layout')
  redirect(pagePlan(budget))
}

// Arrêter et relancer : la campagne s'arrête sur ce qu'elle a dépensé, et une nouvelle campagne reprend le budget qui reste,
// avec de nouvelles dates. Elle garde les ad sets et les ads de l'ancienne, et part « À lancer ».
export async function arreterEtRelancer(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const ancienne = await lireCampagne(String(formData.get('id') ?? ''))
  if (!ancienne || (ancienne.etat !== 'encours' && ancienne.etat !== 'pause')) return { erreur: 'Seule une campagne en cours ou en pause se relance.', valeurs }
  const budget = await lireBudget(ancienne.budget_id)
  const objectif = trouverObjectif(ancienne.objectif)
  if (!budget || !objectif) return { erreur: 'Ce budget est introuvable.', valeurs }

  const jour = aujourdhui()
  const depense = depenseDe(ancienne)
  const reste = cents(ancienne.budget_usd - depense)
  if (reste <= 0) return { erreur: 'Cette campagne a dépensé tout son budget : il ne reste rien à relancer. Utilise « Arrêter ».', valeurs }
  const debut = date(formData.get('debut'))
  const fin = date(formData.get('fin'))
  if (!debut || !fin) return { erreur: 'Saisis les nouvelles dates de début et de fin.', valeurs }
  if (fin < debut) return { erreur: 'La date de fin vient avant la date de début.', valeurs }

  const compte = (await listerComptesPub()).find((c) => c.id === formData.get('compte_id'))
  if (!compte || compte.plateforme !== ancienne.plateforme) return { erreur: `Choisis un compte ${ancienne.plateforme}.`, valeurs }
  if (compte.ferme_le) return { erreur: `Le compte ${compte.nom} est fermé.`, valeurs }
  const { data: reglage } = await supabase
    .from('couts_periode')
    .select('cout')
    .eq('compte_id', compte.id)
    .eq('objectif', objectif.nom)
    .eq('trimestre', trimestreDe(jour))
    .maybeSingle()
  const cout = reglage ? Number(reglage.cout) : compte.id === ancienne.compte_id ? ancienne.cout : null
  if (!cout) return { erreur: `Règle d’abord ton coût de la période pour ${compte.nom} et « ${objectif.nom} », dans Mes informations.`, valeurs }

  // Ce que chaque ad set a dépensé, et ce qui lui reste (en ABO).
  const abo = ancienne.mode === 'abo'
  const depenseAdset = (a: Campagne['adsets'][number]) => cents(a.ads.reduce((s, x) => s + x.depense_usd, 0))
  const restes = ancienne.adsets.map((a) => Math.max(0, cents((a.budget_usd ?? 0) - depenseAdset(a))))
  const nouveauBudget = abo ? cents(restes.reduce((s, r) => s + r, 0)) : lireCentimes(formData.get('budget_usd'))
  if (nouveauBudget <= 0) return { erreur: 'Saisis le budget pub de la nouvelle campagne.', valeurs }
  if (nouveauBudget > reste) return { erreur: `Il reste ${usd(reste)} sur cette campagne : la nouvelle ne peut pas dépasser.`, valeurs }

  // 1. L'ancienne s'arrête aujourd'hui : son budget devient ce qu'elle a dépensé, et son objectif se recalcule dessus.
  const { error: arret } = await supabase
    .from('campagnes')
    .update({
      etat: 'terminee',
      arretee_le: jour,
      fin: ancienne.debut && ancienne.debut > jour ? ancienne.debut : jour,
      budget_usd: depense,
      objectif_calcule: objectifCalcule(depense, ancienne.cout, ancienne.cpm),
    })
    .eq('id', ancienne.id)
  if (arret) return { erreur: 'La campagne n’a pas pu être arrêtée. Réessaie.', valeurs }
  if (abo)
    for (const a of ancienne.adsets) {
      const d = depenseAdset(a)
      await supabase.from('adsets').update({ budget_usd: d, objectif_calcule: objectifCalcule(d, ancienne.cout, ancienne.cpm) }).eq('id', a.id)
    }

  // 2. La nouvelle prend le numéro d'ordre suivant et la date du jour dans son nom.
  const ordre = Math.max(0, ...(await listerCampagnes(budget.id)).map((c) => c.ordre)) + 1
  const { data: creee, error: creation } = await supabase
    .from('campagnes')
    .insert({
      budget_id: budget.id,
      ordre,
      nom: nomCampagne(nomBudget(budget), jour, ancienne.plateforme, ancienne.objectif, ordre),
      plateforme: ancienne.plateforme,
      objectif: ancienne.objectif,
      zone: ancienne.zone,
      ...(ancienne.lieu !== undefined ? { lieu: ancienne.lieu } : {}),
      compte_id: compte.id,
      mode: ancienne.mode,
      budget_usd: nouveauBudget,
      cout,
      cpm: ancienne.cpm,
      objectif_calcule: abo ? restes.reduce((s, r) => s + objectifCalcule(r, cout, ancienne.cpm), 0) : objectifCalcule(nouveauBudget, cout, ancienne.cpm),
      debut,
      fin,
      relance_de: ancienne.id,
    })
    .select('id')
    .single()
  if (creation || !creee) return { erreur: 'La campagne est arrêtée, mais la nouvelle n’a pas pu être créée. Ajoute-la depuis le plan média.', valeurs }

  // 3. Elle reprend les ad sets et les ads (ciblage, créatif, lien), sans leurs résultats.
  for (const [i, a] of ancienne.adsets.entries()) {
    const { data: adset } = await supabase
      .from('adsets')
      .insert({
        campagne_id: creee.id,
        ordre: a.ordre,
        ciblage: a.ciblage,
        budget_usd: abo ? restes[i] : null,
        objectif_calcule: abo ? objectifCalcule(restes[i], cout, ancienne.cpm) : null,
      })
      .select('id')
      .single()
    if (adset && a.ads.length)
      await supabase.from('ads').insert(a.ads.map((x) => ({ adset_id: adset.id, ordre: x.ordre, lien_type: x.lien_type, lien_url: x.lien_url, drive_url: x.drive_url, creatif: x.creatif })))
  }
  revalidatePath('/', 'layout')
  redirect(pagePlan(budget))
}

// ---------- Vie d'un budget : augmenter, terminer, rouvrir, relier sa facture ----------

// Augmente le budget d'un bon de commande ouvert : il ne baisse jamais.
export async function augmenterBudget(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const budget = await lireBudget(String(formData.get('id') ?? ''))
  if (!budget) return { erreur: 'Ce budget est introuvable.', valeurs }
  if (budget.genre !== 'bc') return { erreur: 'Un budget payé d’avance ne s’augmente pas : ajoute un nouveau budget sur une nouvelle facture d’avance.', valeurs }
  if (budget.etat !== 'ouvert') return { erreur: 'Ce bon de commande n’est pas ouvert.', valeurs }
  const nouveau = lireMontant(formData.get('nouveau'))
  if (nouveau <= budget.budget) return { erreur: `Le budget actuel est de ${da(budget.budget)} : le nouveau doit être plus grand. Un budget ne baisse jamais.`, valeurs }
  const { error } = await supabase.rpc('augmenter_budget', { p_budget: budget.id, p_nouveau: nouveau })
  if (error) return { erreur: 'Le budget n’a pas pu être augmenté. Réessaie.', valeurs }
  revalidatePath('/', 'layout')
  redirect(`${pagePlan(budget)}/rentabilite`)
}

// Termine un budget dont toutes les campagnes sont arrêtées, ou le rouvre tant qu'aucune facture ne le règle.
export async function terminerBudget(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const budget = moi ? await lireBudget(String(formData.get('id') ?? '')) : null
  if (!budget) return
  const rouvrir = formData.get('action') === 'rouvrir'
  const { error } = await supabase.rpc(rouvrir ? 'rouvrir_budget' : 'terminer_budget', { p_budget: budget.id })
  revalidatePath('/', 'layout')
  redirect(error || rouvrir ? pagePlan(budget) : `${pagePlan(budget)}/bilan`)
}

// Relie un bon de commande terminé à la facture qui le règle, ou retire le lien.
export async function relierFacture(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const budget = await lireBudget(String(formData.get('id') ?? ''))
  if (!budget || budget.genre !== 'bc') return { erreur: 'Ce bon de commande est introuvable.', valeurs }
  if (budget.etat !== 'termine') return { erreur: 'Termine d’abord ce bon de commande.', valeurs }
  const retirer = formData.get('action') === 'retirer'
  const facture = String(formData.get('facture') ?? '')
  if (!retirer && !estIdentifiant(facture)) return { erreur: 'Choisis la facture.', valeurs }
  const { error } = await supabase.rpc('relier_facture_budget', { p_budget: budget.id, p_facture: retirer ? null : facture })
  if (error) return { erreur: 'La facture n’a pas pu être reliée. Vérifie qu’elle est validée et qu’elle ne règle pas déjà un autre budget.', valeurs }
  revalidatePath('/', 'layout')
  redirect(`${pagePlan(budget)}/bilan`)
}

// ---------- Choisir le compte pub d'une campagne ----------

// Change le compte d'une campagne pas encore lancée : son coût de la période et son objectif calculé suivent.
// Une campagne lancée ne change plus de compte : c'est « Arrêter et relancer ».
export async function choisirCompte(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const campagne = await lireCampagne(String(formData.get('id') ?? ''))
  if (!campagne) return { erreur: 'Cette campagne est introuvable.' }
  if (campagne.etat !== 'alancer') return { erreur: 'Cette campagne est lancée : pour changer de compte, utilise « Arrêter et relancer ».' }
  const budget = await lireBudget(campagne.budget_id)
  const objectif = trouverObjectif(campagne.objectif)
  if (!budget || !objectif) return { erreur: 'Ce budget est introuvable.' }
  const compte = (await listerComptesPub()).find((c) => c.id === formData.get('compte_id'))
  if (!compte) return { erreur: 'Choisis un compte.' }
  if (compte.plateforme !== campagne.plateforme) return { erreur: `Choisis un compte ${campagne.plateforme}.` }
  if (compte.ferme_le) return { erreur: `Le compte ${compte.nom} est fermé.` }
  const { data: reglage } = await supabase
    .from('couts_periode')
    .select('cout')
    .eq('compte_id', compte.id)
    .eq('objectif', objectif.nom)
    .eq('trimestre', trimestreDe(aujourdhui()))
    .maybeSingle()
  const cout = reglage ? Number(reglage.cout) : compte.id === campagne.compte_id ? campagne.cout : null
  if (!cout) return { erreur: `Règle d’abord ton coût de la période pour ${compte.nom} et « ${objectif.nom} », dans Mes informations.` }
  const { error } = await supabase
    .from('campagnes')
    .update({ compte_id: compte.id, cout, objectif_calcule: objectifCalcule(campagne.budget_usd, cout, campagne.cpm) })
    .eq('id', campagne.id)
  if (error) return { erreur: 'Le compte n’a pas pu être changé. Réessaie.' }
  if (campagne.mode === 'abo')
    for (const a of campagne.adsets) await supabase.from('adsets').update({ objectif_calcule: objectifCalcule(a.budget_usd ?? 0, cout, campagne.cpm) }).eq('id', a.id)
  revalidatePath('/', 'layout')
  redirect(pagePlan(budget))
}

// ---------- Dupliquer un plan ----------

// Copie les campagnes d'un budget vers un autre budget ouvert, avec leurs ad sets et leurs ads, « À lancer » et sans dates.
// Chaque campagne garde sa part du budget : les montants suivent le vrai budget pub du budget d'arrivée,
// sans jamais dépasser ce qui lui reste à répartir.
export async function dupliquerPlan(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const source = await lireBudget(String(formData.get('source') ?? ''))
  const arrivee = await lireBudget(String(formData.get('arrivee') ?? ''))
  if (!source) return { erreur: 'Ce plan est introuvable.', valeurs }
  if (!arrivee || arrivee.id === source.id) return { erreur: 'Choisis le budget où copier ce plan.', valeurs }
  if (arrivee.etat !== 'ouvert') return { erreur: 'Ce budget n’est pas ouvert.', valeurs }
  const [modeles, deja] = await Promise.all([listerCampagnes(source.id), listerCampagnes(arrivee.id)])
  if (modeles.length === 0) return { erreur: 'Ce plan n’a pas encore de campagne.', valeurs }

  const dollars = (b: Budget) => calculerBudget({ budget: b.budget, commission_pct: b.commission_pct, part_pct: b.part_pct, taux: b.taux, transaction_pct: b.transaction_pct }).dollars
  const total = modeles.reduce((s, c) => s + c.budget_usd, 0)
  const reste = resteARepartir(arrivee, deja)
  if (reste <= 0) return { erreur: `${nomBudget(arrivee)} n’a plus rien à répartir.`, valeurs }
  const rapport = total > 0 ? Math.min(dollars(arrivee) / dollars(source), reste / total) : 0
  // Arrondi au cent du dessous, sans se faire piéger par les décimales (115,63 reste 115,63).
  const part = (n: number) => Math.floor(Math.round(n * rapport * 10000) / 100) / 100

  const jour = aujourdhui()
  const trimestre = trimestreDe(jour)
  const { data: reglages } = await supabase.from('couts_periode').select('compte_id,objectif,cout').eq('trimestre', trimestre)
  const regle = (compte: string, objectif: string) => (reglages as { compte_id: string; objectif: string; cout: number }[] | null)?.find((r) => r.compte_id === compte && r.objectif === objectif)?.cout
  // Chez un autre client, les créatifs sont à revalider.
  const memeClient = source.client_id === arrivee.client_id
  let ordre = Math.max(0, ...deja.map((c) => c.ordre))
  let copiees = 0
  for (const m of modeles) {
    ordre += 1
    const abo = m.mode === 'abo'
    // Le coût de la période d'aujourd'hui pour ce compte et cet objectif ; à défaut, celui de la campagne copiée.
    const cout = Number(regle(m.compte_id, m.objectif) ?? m.cout)
    const parts = m.adsets.map((a) => part(a.budget_usd ?? 0))
    const budgetUsd = abo ? cents(parts.reduce((s, x) => s + x, 0)) : part(m.budget_usd)
    const { data: creee, error } = await supabase
      .from('campagnes')
      .insert({
        budget_id: arrivee.id,
        ordre,
        nom: nomCampagne(nomBudget(arrivee), jour, m.plateforme, m.objectif, ordre),
        plateforme: m.plateforme,
        objectif: m.objectif,
        zone: m.zone,
        ...(m.lieu !== undefined ? { lieu: m.lieu } : {}),
        compte_id: m.compte_id,
        mode: m.mode,
        budget_usd: budgetUsd,
        cout,
        cpm: m.cpm,
        objectif_calcule: abo ? parts.reduce((s, x) => s + objectifCalcule(x, cout, m.cpm), 0) : objectifCalcule(budgetUsd, cout, m.cpm),
      })
      .select('id')
      .single()
    if (error || !creee) return { erreur: `La copie s’est arrêtée après ${copiees} ${copiees > 1 ? 'campagnes' : 'campagne'}. Réessaie.`, valeurs }
    for (const [i, a] of m.adsets.entries()) {
      const { data: adset } = await supabase
        .from('adsets')
        .insert({ campagne_id: creee.id, ordre: a.ordre, ciblage: a.ciblage, budget_usd: abo ? parts[i] : null, objectif_calcule: abo ? objectifCalcule(parts[i], cout, m.cpm) : null })
        .select('id')
        .single()
      if (adset && a.ads.length)
        await supabase
          .from('ads')
          .insert(a.ads.map((x) => ({ adset_id: adset.id, ordre: x.ordre, lien_type: x.lien_type, lien_url: x.lien_url, drive_url: x.drive_url, creatif: memeClient ? x.creatif : 'afournir' })))
    }
    copiees += 1
  }
  revalidatePath('/', 'layout')
  redirect(pagePlan(arrivee))
}

// ---------- Import des résultats ----------

// Enregistre les résultats lus dans un fichier : une ligne par ad, le cumul à la date du fichier.
// Le dépensé est dans la devise du compte : il est ramené au dollar avec le taux du compte.
export async function importerResultats(compteId: string, jusquAu: string, lignes: { ad: string; resultat: number; depense: number }[]): Promise<{ erreur?: string; ok?: string }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const compte = (await listerComptesPub()).find((c) => c.id === compteId)
  if (!compte) return { erreur: 'Choisis le compte pub du fichier.' }
  if (!DATE.test(jusquAu)) return { erreur: 'Saisis la date des résultats.' }
  if (!Array.isArray(lignes) || lignes.length === 0) return { erreur: 'Aucune ad à importer.' }
  if (lignes.length > 2000) return { erreur: 'Ce fichier a trop de lignes : importe-le en plusieurs fois.' }

  // Seules les ads des campagnes de ce compte se mettent à jour.
  const { data: campagnes, error } = await supabase.from('campagnes').select('id,adsets(ads(id))').eq('compte_id', compte.id)
  if (error) return { erreur: 'Les campagnes de ce compte n’ont pas pu être lues. Réessaie.' }
  const connues = new Set((campagnes as unknown as { adsets: { ads: { id: string }[] }[] }[]).flatMap((c) => c.adsets.flatMap((a) => a.ads.map((x) => x.id))))
  const taux = compte.taux_dollar && compte.taux_dollar > 0 ? compte.taux_dollar : 1
  let faites = 0
  for (const l of lignes) {
    if (!connues.has(l.ad)) continue
    const resultat = Math.max(0, Math.round(Number(l.resultat) || 0))
    const depense = Math.max(0, cents(Number(l.depense) || 0))
    const { error: echec } = await supabase.from('ads').update({ resultat, depense, depense_usd: cents(depense / taux), resultats_au: jusquAu }).eq('id', l.ad)
    if (echec) return { erreur: `L’import s’est arrêté après ${faites} ads. Réessaie.` }
    faites += 1
  }
  if (faites === 0) return { erreur: 'Aucune ad de ce fichier n’appartient à une campagne de ce compte.' }
  // Une campagne arrêtée suit ses derniers chiffres : son budget reste ce qu'elle a dépensé.
  for (const c of await listerCampagnesDuCompte(compte.id)) if (c.etat === 'terminee') await ajusterTerminee(supabase, c)
  revalidatePath('/', 'layout')
  return { ok: `${faites} ${faites > 1 ? 'ads importées' : 'ad importée'}.` }
}

// ---------- Plan média d'une agence partenaire ----------

// J'accepte le plan d'une agence : je choisis le compte pub de chaque campagne et je garde (ou corrige) son coût prévu.
// Rubis relit tout le plan, calcule les budgets en dollars et les objectifs, puis la base crée campagnes, ad sets et ads d'un seul coup.
export async function accepterPlanAgence(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const recu = await lirePlanRecu(String(formData.get('plan_id') ?? ''))
  if (!recu) return { erreur: 'Ce plan est introuvable.' }
  const { plan, budget, client } = recu
  if (plan.etat !== 'envoye') return { erreur: 'Ce plan n’attend plus de réponse.' }
  if (budget.etat !== 'ouvert') return { erreur: 'Ce bon de commande n’est pas ouvert.' }
  if ((await listerCampagnes(budget.id)).length > 0) return { erreur: 'Ce bon de commande a déjà des campagnes : refuse ce plan avec un motif.' }
  const profil = await lireProfil()
  const lu = lirePlan(plan.brut, { niveau: plan.niveau, plateformes: client.plateformes, limites: profil.limites_ads, budget: budget.budget }, true)
  if ('erreur' in lu) return { erreur: `Ce plan ne passe pas le contrôle : ${lu.erreur}` }

  const comptes = (await listerComptesPub()).filter((c) => !c.client_id && !c.ferme_le)
  const { data: reglages } = await supabase.from('couts_periode').select('compte_id,objectif,cout').eq('trimestre', trimestreDe(aujourdhui()))
  const { dollars } = calculerBudget({ budget: budget.budget, commission_pct: budget.commission_pct, part_pct: budget.part_pct, taux: budget.taux, transaction_pct: budget.transaction_pct })
  const nomBc = nomBudget(budget)
  const lignes = []
  for (const [i, c] of lu.campagnes.entries()) {
    const n = `Campagne ${i + 1}`
    const compte = comptes.find((x) => x.id === formData.get(`compte_${i}`) && x.plateforme === c.plateforme)
    if (!compte) return { erreur: `${n} : choisis son compte pub ${c.plateforme}.` }
    const objectif = trouverObjectif(c.objectif)
    if (!objectif) return { erreur: `${n} : son objectif est inconnu.` }
    const saisi = decimal(formData.get(`cout_${i}`))
    const regle = ((reglages ?? []) as { compte_id: string; objectif: string; cout: number }[]).find((x) => x.compte_id === compte.id && x.objectif === objectif.nom)
    const cout = saisi && saisi > 0 ? saisi : regle ? Number(regle.cout) : null
    if (!cout) return { erreur: `${n} : saisis son coût prévu.` }
    const calcul = calculCampagne(c, budget.budget, dollars, cout, objectif.cpm)
    if (calcul.usd <= 0) return { erreur: `${n} : son budget pub en dollars est nul. Vérifie les leviers du bon de commande.` }
    const statut = (drive: string, cle: string) => (drive && formData.get(cle) === 'on' ? 'valide' : drive ? 'recu' : 'afournir')
    // « Les campagnes » : un premier ad set et un premier ad portent le lien et le créatif donnés par l'agence. Le reste, c'est moi.
    const adsets =
      plan.niveau === 'tout'
        ? c.adsets.map((a, j) => ({
            ordre: j + 1,
            ciblage: a.ciblage,
            budget_usd: c.mode === 'abo' ? calcul.adsets[j].usd : null,
            objectif_calcule: c.mode === 'abo' ? calcul.adsets[j].objectif : null,
            audience: a.audience,
            placements: a.placements,
            ads: a.ads.map((x, k) => ({ ordre: k + 1, lien_type: typeDeLien(x.lien_url), lien_url: x.lien_url, drive_url: x.drive_url, creatif: statut(x.drive_url, `valide_${i}_${j}_${k}`) })),
          }))
        : [{ ordre: 1, ciblage: '', budget_usd: null, objectif_calcule: null, audience: null, placements: null, ads: [{ ordre: 1, lien_type: typeDeLien(c.lien_url), lien_url: c.lien_url, drive_url: c.drive_url, creatif: statut(c.drive_url, `valide_${i}`) }] }]
    lignes.push({
      ordre: i + 1,
      nom: nomCampagne(nomBc, plan.cree_le, c.plateforme, c.objectif, i + 1),
      plateforme: c.plateforme,
      objectif: objectif.nom,
      lieu: c.lieu,
      zone: c.zone.slice(0, 600),
      compte_id: compte.id,
      mode: c.mode,
      budget_usd: calcul.usd,
      cout,
      cpm: objectif.cpm,
      objectif_calcule: calcul.objectif,
      debut: c.debut,
      fin: c.fin,
      adsets,
    })
  }
  const total = cents(lignes.reduce((s, l) => s + l.budget_usd, 0))
  if (total > dollars) return { erreur: `Le total des campagnes (${usd(total)}) dépasse le vrai budget pub du bon de commande (${usd(dollars)}).` }
  const { error } = await supabase.rpc('accepter_plan_agence', { p_plan: plan.id, p_campagnes: lignes })
  if (error) return { erreur: /déjà des campagnes/.test(error.message) ? 'Ce bon de commande a déjà des campagnes.' : /n’attend pas/.test(error.message) ? 'Ce plan n’attend plus de réponse.' : 'Le plan n’a pas pu être accepté. Réessaie.' }
  revalidatePath('/', 'layout')
  redirect(`/clients/${budget.client_id}/budgets/${budget.id}`)
}

// Je refuse le plan d'une agence, toujours avec un motif : elle le lit dans son espace, corrige son plan et le renvoie.
export async function refuserPlanAgence(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const id = String(formData.get('plan_id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Ce plan est introuvable.' }
  const motif = MOTIFS_REFUS.find((m) => m === formData.get('motif'))
  if (!motif) return { erreur: 'Choisis le motif du refus.' }
  const detail = texte(formData.get('detail'), 300).replace(/\s+/g, ' ')
  if (motif === 'Autre motif' && !detail) return { erreur: 'Écris la précision : l’agence doit savoir quoi corriger.' }
  const { data, error } = await supabase
    .from('plans_agence')
    .update({ etat: 'refuse', motif, detail, repondu_le: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('etat', 'envoye')
    .select('id')
  if (error || !data?.length) return { erreur: 'Le plan n’a pas pu être refusé. Il a peut-être déjà reçu une réponse.' }
  revalidatePath('/', 'layout')
  redirect('/a-valider')
}
