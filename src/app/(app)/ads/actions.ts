'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { PLATEFORMES, calculPassee, clientEtBudget, coutDuPrix, daParDollar, dateDuNom, depenseDe, ecrireCout, ecrirePrix, ecrireZone, lireZone, limiteDe, nomCampagne, objectifCalcule, objectifDeMeta, objectifDeTiktok, trimestreDe, trouverObjectif, type Limites } from '@/lib/ads'
import { calculDe, calculerBudget, margeUsd, nomBudget } from '@/lib/budgets'
import { aujourdhui } from '@/lib/calculs'
import { estIdentifiant, lireBudget, lireCampagne, lireClient, lirePlanRecu, lireProfil, listerCampagnes, listerCampagnesDuCompte, listerComptesPub } from '@/lib/donnees'
import { dateFr } from '@/lib/calculs'
import { etiquette, libelleChangement, typerDemande } from '@/lib/demandes-plan'
import { da, lireCentimes, lireMontant, saisies, texte, usd } from '@/lib/format'
import { CTAS, GENRES, lireAudience, placementsLibres, resumeAudience, type AudienceMeta, type PlacementsMeta } from '@/lib/meta'
import { MOTIFS_REFUS, calculCampagne, changementsCorrection, lirePlan, poserCorrection, typeDeLien } from '@/lib/plan-agence'
import { notifier } from '@/lib/notifier'
import { lireCampagneMeta } from '@/lib/donnees-campagnes-meta'
import { campagnesDeLaLlc } from '@/lib/campagnes-llc'
import { jetonMeta } from '@/lib/donnees-meta'
import { appelerMeta } from '@/lib/meta-api'
import { jetonTiktok } from '@/lib/donnees-tiktok'
import { adminClient } from '@/lib/supabase/admin'
import { appelerTiktok } from '@/lib/tiktok-api'
import { lireEtatSurTiktok } from '@/lib/tiktok-envoi'
import { rangerEtatTiktok } from '@/lib/piloter-tiktok'
import { resultatTiktok, synchroniserCampagnesTiktok, type TotauxCampagneTiktok } from '@/lib/tiktok-liaison'
import { estRetourGroupe } from '@/lib/missions'
import { utilisateur } from '@/lib/supabase/server'
import type { Budget, Campagne, Etat, MediaMeta } from '@/lib/types'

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

// ---------- Historique d'un plan d'agence ----------

// J'écris chaque changement du plan d'un client d'agence : l'agence le lit, sauf mes lignes privées (compte, coût, vrai budget).
type Note = { quoi: string; avant?: string | number | null; apres?: string | number | null; note?: string; prive?: boolean }
async function noter(supabase: Awaited<ReturnType<typeof utilisateur>>['supabase'], budget: Pick<Budget, 'id' | 'client_id'>, notes: Note[]) {
  if (!notes.length) return
  const client = await lireClient(budget.client_id)
  if (!client?.agence_id) return
  await supabase.from('historique_plan').insert(
    notes.map((n) => ({ budget_id: budget.id, qui: 'ahmad', quoi: n.quoi, avant: n.avant == null ? null : String(n.avant), apres: n.apres == null ? null : String(n.apres), note: n.note ?? '', prive: Boolean(n.prive) })),
  )
}
// Un budget pub en dollars, au prix de l'agence en dinars.
const enDinars = (b: Budget, montantUsd: number) => {
  const { dollars } = calculerBudget({ budget: b.budget, commission_pct: b.commission_pct, part_pct: b.part_pct, taux: b.taux, transaction_pct: b.transaction_pct })
  return dollars > 0 ? Math.round((b.budget * montantUsd) / dollars) : 0
}
const ETAT_LU: Record<string, string> = { alancer: 'À lancer', encours: 'En cours', pause: 'En pause', terminee: 'Terminée' }

// ---------- Campagnes ----------

const pagePlan = (b: Pick<Budget, 'id' | 'client_id'>) => `/clients/${b.client_id}/budgets/${b.id}`

// Ce que la répartition peut prendre en plus du budget : jusqu'à 100 DA, en dollars de ce budget (17/12/2026).
const margeDe = (b: Budget) => margeUsd(b.budget, calculDe(b).dollars)

// Le prix client (maquettes validées le 29/12/2026) : ce que vaut 1 $ de pub pour le client d'un budget, en dinars de son
// budget ; le coût prévu en dollars d'une campagne au prix client en est tiré. Une campagne sans prix garde son coût.
const tauxClient = (b: Budget) => daParDollar(b.budget, calculDe(b).dollars)
const prixDe = (c: Pick<Campagne, 'prix_client'>) => (Number(c.prix_client) > 0 ? Number(c.prix_client) : null)

// Ce qui reste à répartir sur un budget, en dollars, sans compter une campagne (celle qu'on modifie).
function resteARepartir(budget: Budget, campagnes: Campagne[], sauf?: string) {
  const { dollars } = calculerBudget({ budget: budget.budget, commission_pct: budget.commission_pct, part_pct: budget.part_pct, taux: budget.taux, transaction_pct: budget.transaction_pct })
  return cents(dollars - campagnes.filter((c) => c.id !== sauf).reduce((s, c) => s + c.budget_usd, 0))
}

// Crée une campagne dans un budget, ou la modifie. Son nom se compose tout seul, et son objectif se calcule
// avec le prix client : budget de la campagne ÷ prix, au prix du dollar de ce budget (maquettes validées le 29/12/2026).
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
  if (debut && fin && fin < debut) return { erreur: 'La date de fin vient avant la date de début.', valeurs, champ: 'fin' }

  const compte = (await listerComptesPub()).find((c) => c.id === (lancee ? ancienne!.compte_id : formData.get('compte_id')))
  if (!compte) return { erreur: 'Choisis le compte pub.', valeurs, champ: 'compte_id' }
  if (compte.plateforme !== plateforme) return { erreur: `Le compte ${compte.nom} est un compte ${compte.plateforme}, pas ${plateforme}.`, valeurs, champ: 'compte_id' }
  if (compte.ferme_le && compte.id !== ancienne?.compte_id) return { erreur: `Le compte ${compte.nom} est fermé.`, valeurs, champ: 'compte_id' }

  // Le prix client saisi dans la fenêtre : le prix envoyé au client dans le plan média. Une campagne lancée garde le sien.
  const prix = lancee ? null : decimal(formData.get('prix'))
  if (!lancee && (prix === null || prix <= 0)) return { erreur: 'Saisis le prix client : ce que le client paie un résultat dans ton plan média.', valeurs, champ: 'prix' }
  if (prix !== null && prix > 1_000_000_000) return { erreur: 'Ce prix est trop grand.', valeurs, champ: 'prix' }
  const taux = tauxClient(budget)
  if (!lancee && taux <= 0) return { erreur: 'Ce budget n’a pas de vrai budget pub : vérifie sa part dépensée en pub et son taux du dollar.', valeurs }
  // Le coût prévu en dollars, tiré du prix au prix du dollar de ce budget.
  const cout = lancee ? ancienne!.cout : coutDuPrix(prix as number, taux)
  if (!cout) return { erreur: 'Ce prix est trop petit.', valeurs, champ: 'prix' }

  const mode = formData.get('mode') === 'abo' ? 'abo' : 'cbo'
  const campagnes = await listerCampagnes(budget.id)
  // CBO : le budget se saisit sur la campagne. ABO : il se saisit sur chaque ad set, et la campagne fait le total.
  const adsets = ancienne?.adsets ?? []
  const budgetUsd = mode === 'cbo' ? lireCentimes(formData.get('budget_usd')) : cents(adsets.reduce((s, a) => s + (a.budget_usd ?? 0), 0))
  if (mode === 'cbo' && budgetUsd <= 0) return { erreur: 'Saisis le budget pub de la campagne, en dollars.', valeurs, champ: 'budget_usd' }
  const reste = resteARepartir(budget, campagnes, ancienne?.id)
  if (budgetUsd > cents(reste + margeDe(budget))) return { erreur: `Il reste ${usd(Math.max(reste, 0))} à répartir sur ce budget : la campagne ne peut pas dépasser.`, valeurs, champ: 'budget_usd' }
  // Le budget d'une campagne lancée ne descend jamais sous ce qu'elle a déjà dépensé.
  if (lancee && mode === 'cbo' && budgetUsd < depenseDe(ancienne!)) return { erreur: `Cette campagne a déjà dépensé ${usd(depenseDe(ancienne!))} : son budget ne peut pas descendre dessous.`, valeurs, champ: 'budget_usd' }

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
    // Avant le lancement, l'objectif suit le prix saisi : il n'est plus celui posé à la main.
    ...(lancee ? {} : { prix_client: Math.round((prix as number) * 10000) / 10000, objectif_du_plan: false }),
    debut,
    fin,
    // La date du nom est celle où la campagne a été ajoutée au plan : elle ne change plus ensuite.
    nom: lancee ? ancienne!.nom : nomCampagne(clientEtBudget((await lireClient(budget.client_id))?.nom ?? '', nomBudget(budget)), (ancienne && dateDuNom(ancienne.nom)) ?? aujourdhui(), plateforme, objectif.nom, ordre),
  }
  // Le lieu de conversion s'écrit s'il est choisi. Tant que la base n'a pas une colonne (« lieu », « prix_client »,
  // « objectif_du_plan »), la campagne s'enregistre sans elle.
  const lieu = lancee ? (ancienne!.lieu ?? '') : texte(formData.get('lieu'), 80)
  const enregistrer = async (ecrire: (f: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }>) => {
    let f: Record<string, unknown> = { ...fiche, lieu }
    let r = await ecrire(f)
    for (const colonne of ['prix_client', 'objectif_du_plan', 'lieu']) {
      if (!r.error || !r.error.message.includes(colonne) || !(colonne in f)) continue
      f = Object.fromEntries(Object.entries(f).filter(([cle]) => cle !== colonne))
      r = await ecrire(f)
    }
    return r
  }
  if (ancienne) {
    const { error } = await enregistrer((f) => supabase.from('campagnes').update(f).eq('id', ancienne.id))
    if (error) return { erreur: 'La campagne n’a pas pu être enregistrée. Réessaie.', valeurs }
    const etq = etiquette(ancienne, campagnes)
    const comptes = await listerComptesPub()
    const nomCompte = (id: string) => comptes.find((c) => c.id === id)?.nom ?? '—'
    const visibles: string[] = []
    if (ancienne.budget_usd !== fiche.budget_usd) visibles.push(`Budget de ${etq} : de ${da(enDinars(budget, ancienne.budget_usd))} à ${da(enDinars(budget, fiche.budget_usd))}.`)
    if (ancienne.zone !== fiche.zone) visibles.push(`Zone de ${etq} : ${fiche.zone || '—'}.`)
    if (ancienne.debut !== fiche.debut || ancienne.fin !== fiche.fin) visibles.push(`Dates de ${etq} : ${dateFr(fiche.debut) || '—'} au ${dateFr(fiche.fin) || '—'}.`)
    if (visibles.length) await notifier(supabase, budget.client_id, { titre: 'Plan modifié par votre agence', detail: visibles.join(' '), lien: `/espace/clients/${budget.client_id}/plan/${budget.id}` })
    await noter(supabase, budget, [
      ...(ancienne.budget_usd !== fiche.budget_usd
        ? [
            { quoi: `Budget de ${etq}`, avant: enDinars(budget, ancienne.budget_usd), apres: enDinars(budget, fiche.budget_usd) },
            { quoi: `Vrai budget de ${etq}`, avant: usd(ancienne.budget_usd), apres: usd(fiche.budget_usd), prive: true },
          ]
        : []),
      ...(ancienne.zone !== fiche.zone ? [{ quoi: `Zone de ${etq}`, avant: ancienne.zone || '—', apres: fiche.zone || '—' }] : []),
      ...(ancienne.debut !== fiche.debut ? [{ quoi: `Date de début de ${etq}`, avant: dateFr(ancienne.debut) || '—', apres: dateFr(fiche.debut) || '—' }] : []),
      ...(ancienne.fin !== fiche.fin ? [{ quoi: `Date de fin de ${etq}`, avant: dateFr(ancienne.fin) || '—', apres: dateFr(fiche.fin) || '—' }] : []),
      ...(ancienne.compte_id !== fiche.compte_id ? [{ quoi: `Compte pub de ${etq}`, avant: nomCompte(ancienne.compte_id), apres: nomCompte(fiche.compte_id), prive: true }] : []),
      ...(!lancee && prixDe(ancienne) !== prix ? [{ quoi: `Prix client de ${etq}`, avant: prixDe(ancienne) ? `${ecrirePrix(prixDe(ancienne) as number)} DA` : '—', apres: `${ecrirePrix(prix as number)} DA` }] : []),
      ...(ancienne.cout !== fiche.cout ? [{ quoi: `Coût prévu de ${etq}`, avant: `${ecrireCout(ancienne.cout)} $`, apres: `${ecrireCout(fiche.cout)} $`, prive: true }] : []),
    ])
    // En ABO, chaque ad set garde son budget : son objectif se recalcule avec le coût retenu. En CBO, ils n'en portent pas.
    for (const a of adsets) {
      const maj = mode === 'abo' ? { objectif_calcule: objectifCalcule(a.budget_usd ?? 0, cout, objectif.cpm), budget_usd: a.budget_usd ?? 0 } : { objectif_calcule: null, budget_usd: null }
      await supabase.from('adsets').update(maj).eq('id', a.id)
    }
  } else {
    const { error } = await enregistrer((f) => supabase.from('campagnes').insert({ ...f, budget_id: budget.id, ordre }))
    if (error) return { erreur: 'La campagne n’a pas pu être créée. Réessaie.', valeurs }
    // Comme dans Meta : une campagne naît avec son Ad set 1 et son Ad 1, prêts à compléter.
    const { data: nee } = await supabase.from('campagnes').select('id').eq('budget_id', budget.id).eq('ordre', ordre).maybeSingle()
    if (nee) {
      const { data: as1 } = await supabase.from('adsets').insert({ campagne_id: nee.id, ordre: 1, ciblage: '', budget_usd: null, objectif_calcule: null }).select('id').single()
      if (as1) await supabase.from('ads').insert({ adset_id: as1.id, ordre: 1, lien_type: 'site', lien_url: '', drive_url: '', creatif: 'afournir' })
    }
    const ajoutee = etiquette({ objectif: fiche.objectif, ordre }, [...campagnes, { objectif: fiche.objectif }])
    await noter(supabase, budget, [{ quoi: `Campagne ajoutée : ${ajoutee}`, apres: enDinars(budget, fiche.budget_usd) }])
    await notifier(supabase, budget.client_id, { titre: 'Campagne ajoutée', detail: `${ajoutee}, ${da(enDinars(budget, fiche.budget_usd))}, sur ${nomBudget(budget)}.`, lien: `/espace/clients/${budget.client_id}/plan/${budget.id}` })
    const demande = String(formData.get('demande_id') ?? '')
    if (estIdentifiant(demande)) {
      const { data: creee } = await supabase.from('campagnes').select('id').eq('budget_id', budget.id).eq('ordre', ordre).maybeSingle()
      await supabase.from('demandes').update({ etat: 'preparee', traitee_le: aujourdhui(), campagne_id: creee?.id ?? null }).eq('id', demande).eq('client_id', budget.client_id)
    }
  }
  revalidatePath('/clients', 'layout')
  redirect(suite(formData, pagePlan(budget)))
}

// Supprime une campagne qui n'est pas encore lancée, avec ses ad sets et ses ads.
export async function supprimerCampagne(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const campagne = moi ? await lireCampagne(String(formData.get('id') ?? '')) : null
  if (!campagne || campagne.etat !== 'alancer') return
  const budget = await lireBudget(campagne.budget_id)
  await supabase.from('campagnes').delete().eq('id', campagne.id)
  if (budget) await noter(supabase, budget, [{ quoi: `Campagne retirée : ${etiquette(campagne, await listerCampagnes(budget.id).then((l) => [...l, campagne]))}`, avant: enDinars(budget, campagne.budget_usd) }])
  revalidatePath('/clients', 'layout')
  redirect(budget ? pagePlan(budget) : '/clients')
}

// ---------- Ad sets et ads ----------

const pageDetail = (b: Pick<Budget, 'id' | 'client_id'>) => `${pagePlan(b)}/detail`
// Après l'enregistrement : l'éditeur du plan quand on y était (« apres »), ou le planning d'un groupe (31/12/2026) ; sinon la
// page habituelle.
const suite = (formData: FormData, defaut: string) => {
  const a = String(formData.get('apres') ?? '')
  return /^\/clients\/[0-9a-f-]{36}\/budgets\/[0-9a-f-]{36}\/editeur(\?[\w=&-]*)?$/.test(a) || estRetourGroupe(a) ? a : defaut
}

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
    if (budgetUsd <= 0) return { erreur: 'Saisis le budget de l’ad set, en dollars.', valeurs, champ: 'budget_usd' }
    const autres = cents(campagne.adsets.filter((a) => a.id !== ancien?.id).reduce((s, a) => s + (a.budget_usd ?? 0), 0))
    const reste = cents(resteARepartir(budget, await listerCampagnes(budget.id), campagne.id) - autres)
    if (budgetUsd > cents(reste + margeDe(budget))) return { erreur: `Il reste ${usd(Math.max(reste, 0))} à répartir sur ce budget : l’ad set ne peut pas dépasser.`, valeurs, champ: 'budget_usd' }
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
    // Meta n'accepte des placements manuels que pour Notoriété et Trafic : sinon, ils restent Advantage+.
    const manuels = formData.get('placements_mode') === 'manuels' && placementsLibres(campagne.objectif)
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
  redirect(suite(formData, pageDetail(budget)))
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

  const type = (['site', 'whatsapp', 'appel', 'autre', 'aucun'] as const).find((t) => t === formData.get('lien_type')) ?? 'aucun'
  // Une pub d'appel garde le numéro à appeler, au format international (+213…).
  const brut = type === 'aucun' ? '' : texte(formData.get('lien_url'), 500)
  const url = type === 'appel' ? brut.replace(/[\s.()-]/g, '').replace(/^00/, '+') : brut
  if (type === 'appel' && !/^\+\d{8,15}$/.test(url)) return { erreur: 'Saisis le numéro à appeler au format international, par exemple +213 550 00 00 00.', valeurs }
  if (type !== 'aucun' && type !== 'appel' && !/^https?:\/\/\S+$/i.test(url)) return { erreur: 'Saisis le lien de destination, avec https:// au début.', valeurs }
  const texteAd = texte(formData.get('texte'), 2000)
  const titre = texte(formData.get('titre'), 255)
  const drive = texte(formData.get('drive_url'), 500)
  if (drive && !/^https?:\/\/\S+$/i.test(drive)) return { erreur: 'Le lien du créatif dans Drive doit commencer par https://.', valeurs }
  const creatif = (['afournir', 'recu', 'valide'] as const).find((c) => c === formData.get('creatif')) ?? 'afournir'
  // Le créatif pris dans la bibliothèque de Meta (média du compte, publication de la page ou d'Instagram).
  let mediaMeta: MediaMeta | null = null
  try {
    const brutMedia = JSON.parse(String(formData.get('meta_media') ?? '') || 'null') as Partial<MediaMeta> | null
    if (brutMedia && ['image', 'video', 'publication', 'instagram'].includes(String(brutMedia.genre)) && /^[\w:.-]{1,120}$/.test(String(brutMedia.id)))
      mediaMeta = { genre: brutMedia.genre as MediaMeta['genre'], id: String(brutMedia.id), apercu: /^https:\/\//.test(String(brutMedia.apercu ?? '')) ? String(brutMedia.apercu).slice(0, 1500) : '', nom: texte(brutMedia.nom ?? '', 200) }
  } catch {
    mediaMeta = null
  }
  // Un créatif ne peut pas être reçu ni validé sans son fichier.
  if (creatif !== 'afournir' && !drive && !mediaMeta) return { erreur: 'Ajoute le créatif (fichier, lien Drive ou média de Meta) avant de le marquer reçu ou validé.', valeurs }

  const cta = CTAS.some(([v]) => v === formData.get('cta')) ? String(formData.get('cta')) : ''
  const format = formData.get('format') === 'carrousel' ? 'carrousel' : 'unique'
  if (format === 'carrousel' && mediaMeta) return { erreur: 'Un carrousel se fait avec un dossier Drive de 2 à 10 images, pas avec un média de Meta.', valeurs }
  const fiche = { lien_type: type, lien_url: url, drive_url: mediaMeta ? '' : drive, meta_media: mediaMeta, texte: texteAd, titre, creatif, cta, format }
  const { error } =
    ancien && ancien.adset_id === adset.id
      ? await supabase.from('ads').update(fiche).eq('id', ancien.id)
      : ancien
        ? await supabase.from('ads').update({ ...fiche, adset_id: adset.id, ordre: Math.max(0, ...adset.ads.map((a) => a.ordre)) + 1 }).eq('id', ancien.id)
        : await supabase.from('ads').insert({ ...fiche, adset_id: adset.id, ordre: Math.max(0, ...adset.ads.map((a) => a.ordre)) + 1 })
  if (error) return { erreur: 'L’ad n’a pas pu être enregistré. Réessaie.', valeurs }
  if (creatif === 'valide' && ancien?.creatif !== 'valide') {
    const etq = etiquette(campagne, await listerCampagnes(budget.id))
    await noter(supabase, budget, [{ quoi: `Créatif validé : ${etq}`, avant: ancien ? (ancien.creatif === 'recu' ? 'Reçu' : 'À fournir') : '—', apres: 'Validé' }])
    await notifier(supabase, budget.client_id, { titre: 'Créatif validé', detail: `${etq}, ${nomBudget(budget)}.`, lien: `/espace/clients/${budget.client_id}/plan/${budget.id}` })
  }
  revalidatePath('/clients', 'layout')
  redirect(suite(formData, pageDetail(budget)))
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
  redirect(budget ? suite(formData, pageDetail(budget)) : '/clients')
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
  // Un objectif posé à la main (celui du plan média) ne bouge pas : seul le budget suit le dépensé.
  return supabase
    .from('campagnes')
    .update(c.objectif_du_plan ? { budget_usd: depense } : { budget_usd: depense, objectif_calcule: objectifCalcule(depense, c.cout, c.cpm) })
    .eq('id', c.id)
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
  // Une campagne reliée à Meta se lance et se reprend chez Meta (« Publier sur Meta ») : Rubis suit ce que Meta fait.
  if (campagne.meta_campagne_id && !campagne.meta_publiee_le && (action === 'lancer' || action === 'reprendre'))
    return { erreur: 'Cette campagne est en brouillon sur Meta : publie-la depuis « Publier sur Meta ».' }
  if (campagne.meta_campagne_id && campagne.meta_publiee_le && action === 'lancer') return { erreur: 'Cette campagne est déjà publiée sur Meta.' }
  // De même pour TikTok (lot D, 24/12/2026) : une campagne envoyée par Rubis se publie depuis « Vérifier et publier ». Reliée à
  // une campagne qui existe chez TikTok (publiée, ou créée chez TikTok puis attribuée), elle se pilote chez TikTok.
  const surTiktok = Boolean(campagne.tiktok_campagne_id) && (Boolean(campagne.tiktok_publiee_le) || !campagne.tiktok_envoyee_le)
  if (campagne.tiktok_campagne_id && !surTiktok && (action === 'lancer' || action === 'reprendre'))
    return { erreur: 'Cette campagne est en brouillon sur TikTok : publie-la depuis « Vérifier et publier ».' }
  if (campagne.tiktok_campagne_id && campagne.tiktok_publiee_le && action === 'lancer') return { erreur: 'Cette campagne est déjà publiée sur TikTok.' }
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
  // Publiée sur Meta : la pause, la reprise et l'arrêt se font d'abord chez Meta. Si Meta refuse, rien ne change dans Rubis.
  if (campagne.meta_campagne_id && campagne.meta_publiee_le) {
    const jeton = await jetonMeta(moi)
    if (!jeton) return { erreur: 'Meta n’est plus connecté : reconnecte-le dans Mes informations, puis recommence.' }
    try {
      await appelerMeta(campagne.meta_campagne_id, { status: action === 'reprendre' ? 'ACTIVE' : 'PAUSED' }, { jeton, methode: 'POST' })
    } catch (e) {
      return { erreur: `Meta a refusé : ${e instanceof Error ? e.message : 'Meta ne répond pas'}. Rien n’a changé.` }
    }
  }
  // Sur TikTok : la pause, la reprise et l'arrêt se font d'abord chez TikTok. Si TikTok refuse, rien ne change dans Rubis.
  if (surTiktok && campagne.tiktok_campagne_id && action !== 'lancer') {
    const jeton = await jetonTiktok(moi)
    if (!jeton) return { erreur: 'TikTok n’est plus connecté : reconnecte-le dans Mes informations, puis recommence.' }
    const { data: lue } = await supabase.from('tiktok_campagnes').select('compte_id').eq('id', campagne.tiktok_campagne_id).maybeSingle()
    const compte = (lue as { compte_id: string } | null)?.compte_id
    if (!compte) return { erreur: 'Rubis ne lit plus cette campagne chez TikTok : rien n’a changé.' }
    try {
      await appelerTiktok('/campaign/status/update/', { advertiser_id: compte, campaign_ids: [campagne.tiktok_campagne_id], operation_status: action === 'reprendre' ? 'ENABLE' : 'DISABLE' }, jeton, 'POST')
    } catch (e) {
      return { erreur: `TikTok a refusé : ${e instanceof Error ? e.message.replace(/[.\s]+$/, '') : 'TikTok ne répond pas'}. Rien n’a changé.` }
    }
    // Relu chez TikTok et rangé, pour que Media buying soit juste tout de suite (sans attendre la lecture de l'heure).
    try {
      const e = await lireEtatSurTiktok(jeton, compte, campagne.tiktok_campagne_id)
      await rangerEtatTiktok(moi, { objet: e.campagne, campagne: e.campagne, adgroup: null, tous: { adgroups: e.adgroups, ads: e.ads } })
    } catch {
      // La lecture de l'heure rangera ce que TikTok dit.
    }
  }
  const { error } = await supabase.from('campagnes').update(maj).eq('id', campagne.id)
  if (error) return { erreur: 'L’action n’a pas pu être faite. Réessaie.' }
  if (action === 'arreter') await ajusterTerminee(supabase, campagne)
  const libelles: Record<string, string> = { lancer: 'Campagne lancée', pause: 'Campagne mise en pause', reprendre: 'Campagne reprise', arreter: 'Campagne arrêtée' }
  const etq = etiquette(campagne, await listerCampagnes(budget.id))
  await noter(supabase, budget, [{ quoi: `${libelles[action]} : ${etq}`, avant: ETAT_LU[campagne.etat], apres: ETAT_LU[maj.etat] }])
  await notifier(supabase, budget.client_id, { titre: libelles[action], detail: `${etq}, ${nomBudget(budget)}.`, lien: `/espace/clients/${budget.client_id}/plan/${budget.id}` })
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
  if (fin < debut) return { erreur: 'La date de fin vient avant la date de début.', valeurs, champ: 'fin' }

  const compte = (await listerComptesPub()).find((c) => c.id === formData.get('compte_id'))
  if (!compte || compte.plateforme !== ancienne.plateforme) return { erreur: `Choisis un compte ${ancienne.plateforme}.`, valeurs }
  if (compte.ferme_le) return { erreur: `Le compte ${compte.nom} est fermé.`, valeurs, champ: 'compte_id' }
  const { data: reglage } = await supabase
    .from('couts_periode')
    .select('cout')
    .eq('compte_id', compte.id)
    .eq('objectif', objectif.nom)
    .eq('trimestre', trimestreDe(jour))
    .maybeSingle()
  // Une campagne au prix client garde son prix : son coût en dollars en est tiré, quel que soit le compte.
  const prixAncien = prixDe(ancienne)
  const cout = prixAncien ? coutDuPrix(prixAncien, tauxClient(budget)) : reglage ? Number(reglage.cout) : compte.id === ancienne.compte_id ? ancienne.cout : null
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
      ...(ancienne.objectif_du_plan ? {} : { objectif_calcule: objectifCalcule(depense, ancienne.cout, ancienne.cpm) }),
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
      nom: nomCampagne(clientEtBudget((await lireClient(budget.client_id))?.nom ?? '', nomBudget(budget)), jour, ancienne.plateforme, ancienne.objectif, ordre),
      plateforme: ancienne.plateforme,
      objectif: ancienne.objectif,
      zone: ancienne.zone,
      ...(ancienne.lieu !== undefined ? { lieu: ancienne.lieu } : {}),
      compte_id: compte.id,
      mode: ancienne.mode,
      budget_usd: nouveauBudget,
      cout,
      ...(prixAncien ? { prix_client: prixAncien } : {}),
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
        // L'audience et les placements Meta suivent : la campagne relancée cible pareil.
        ...(a.audience ? { audience: a.audience } : {}),
        ...(a.placements ? { placements: a.placements } : {}),
      })
      .select('id')
      .single()
    if (adset && a.ads.length)
      await supabase.from('ads').insert(a.ads.map((x) => ({ adset_id: adset.id, ordre: x.ordre, lien_type: x.lien_type, lien_url: x.lien_url, drive_url: x.drive_url, creatif: x.creatif, texte: x.texte ?? '', titre: x.titre ?? '' })))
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
  // Une campagne au prix client garde son coût, tiré de son prix : changer de compte ne change pas son objectif.
  const cout = prixDe(campagne) ? campagne.cout : reglage ? Number(reglage.cout) : compte.id === campagne.compte_id ? campagne.cout : null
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
  const clientArrivee = (await lireClient(arrivee.client_id))?.nom ?? ''
  let ordre = Math.max(0, ...deja.map((c) => c.ordre))
  let copiees = 0
  for (const m of modeles) {
    ordre += 1
    const abo = m.mode === 'abo'
    // Chez le même client, une campagne au prix client garde son prix, et son coût en dollars suit le prix du dollar du budget
    // d'arrivée. Sinon, le coût de la période d'aujourd'hui pour ce compte et cet objectif ; à défaut, celui de la campagne copiée.
    const prix = memeClient ? prixDe(m) : null
    const cout = prix ? coutDuPrix(prix, tauxClient(arrivee)) : Number(regle(m.compte_id, m.objectif) ?? m.cout)
    const parts = m.adsets.map((a) => part(a.budget_usd ?? 0))
    const budgetUsd = abo ? cents(parts.reduce((s, x) => s + x, 0)) : part(m.budget_usd)
    const { data: creee, error } = await supabase
      .from('campagnes')
      .insert({
        budget_id: arrivee.id,
        ordre,
        nom: nomCampagne(clientEtBudget(clientArrivee, nomBudget(arrivee)), jour, m.plateforme, m.objectif, ordre),
        plateforme: m.plateforme,
        objectif: m.objectif,
        zone: m.zone,
        ...(m.lieu !== undefined ? { lieu: m.lieu } : {}),
        compte_id: m.compte_id,
        mode: m.mode,
        budget_usd: budgetUsd,
        cout,
        ...(prix ? { prix_client: prix } : {}),
        cpm: m.cpm,
        objectif_calcule: abo ? parts.reduce((s, x) => s + objectifCalcule(x, cout, m.cpm), 0) : objectifCalcule(budgetUsd, cout, m.cpm),
      })
      .select('id')
      .single()
    if (error || !creee) return { erreur: `La copie s’est arrêtée après ${copiees} ${copiees > 1 ? 'campagnes' : 'campagne'}. Réessaie.`, valeurs }
    for (const [i, a] of m.adsets.entries()) {
      const { data: adset } = await supabase
        .from('adsets')
        .insert({ campagne_id: creee.id, ordre: a.ordre, ciblage: a.ciblage, budget_usd: abo ? parts[i] : null, objectif_calcule: abo ? objectifCalcule(parts[i], cout, m.cpm) : null, ...(a.audience ? { audience: a.audience } : {}), ...(a.placements ? { placements: a.placements } : {}) })
        .select('id')
        .single()
      if (adset && a.ads.length)
        await supabase
          .from('ads')
          .insert(a.ads.map((x) => ({ adset_id: adset.id, ordre: x.ordre, lien_type: x.lien_type, lien_url: x.lien_url, drive_url: x.drive_url, creatif: memeClient ? x.creatif : 'afournir', texte: x.texte ?? '', titre: x.titre ?? '' })))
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
  const duCompte = await listerCampagnesDuCompte(compte.id)
  for (const c of duCompte) if (c.etat === 'terminee') await ajusterTerminee(supabase, c)
  // Chaque client d'agence touché par l'import l'apprend par sa cloche.
  const budgetsTouches = [...new Set(duCompte.map((c) => c.budget_id))]
  const clientsTouches = new Set<string>()
  for (const id of budgetsTouches) {
    const b = await lireBudget(id)
    if (b) clientsTouches.add(b.client_id)
  }
  for (const id of clientsTouches) await notifier(supabase, id, { titre: 'Résultats mis à jour', detail: `Les résultats de vos campagnes sont à jour jusqu’au ${dateFr(jusquAu)}.`, lien: `/espace/clients/${id}` })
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
  const ctxPlan = { niveau: plan.niveau, plateformes: client.plateformes, limites: profil.limites_ads, budget: budget.budget }
  const recuLu = lirePlan(plan.brut, ctxPlan, true)
  if ('erreur' in recuLu) return { erreur: `Ce plan ne passe pas le contrôle : ${recuLu.erreur}` }
  // Ma version corrigée, posée sur le plan reçu (même structure, mêmes liens), puis relue et contrôlée comme lui.
  let brutCorrige: unknown = null
  try {
    brutCorrige = JSON.parse(String(formData.get('plan_corrige') ?? 'null'))
  } catch {
    return { erreur: 'Ta correction n’a pas pu être lue. Recharge la page.' }
  }
  let lu = recuLu
  if (brutCorrige !== null) {
    const pose = poserCorrection(recuLu.campagnes, brutCorrige)
    if ('erreur' in pose) return { erreur: pose.erreur }
    const corrige = lirePlan(pose, ctxPlan, true)
    if ('erreur' in corrige) return { erreur: `Ta correction ne passe pas le contrôle : ${corrige.erreur}` }
    lu = corrige
  }
  const corrections = changementsCorrection(recuLu.campagnes, lu.campagnes)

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
            ads: a.ads.map((x, k) => ({ ordre: k + 1, lien_type: typeDeLien(x.lien_url), lien_url: x.lien_url, drive_url: x.drive_url, texte: x.texte, titre: x.titre, creatif: statut(x.drive_url, `valide_${i}_${j}_${k}`) })),
          }))
        : [{ ordre: 1, ciblage: '', budget_usd: null, objectif_calcule: null, audience: null, placements: null, ads: [{ ordre: 1, lien_type: typeDeLien(c.lien_url), lien_url: c.lien_url, drive_url: c.drive_url, creatif: statut(c.drive_url, `valide_${i}`) }] }]
    lignes.push({
      ordre: i + 1,
      nom: nomCampagne(clientEtBudget(client.nom, nomBc), plan.cree_le, c.plateforme, c.objectif, i + 1),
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
  await noter(supabase, budget, [...corrections, { quoi: 'Plan accepté', avant: 'En attente', apres: 'Accepté' }])
  await notifier(supabase, budget.client_id, { titre: 'Plan média accepté', detail: `${nomBc}, ${lignes.length} campagne${lignes.length > 1 ? 's' : ''}, ${da(lu.campagnes.reduce((s, c) => s + c.budget, 0))}.`, lien: `/espace/clients/${budget.client_id}/plan/${budget.id}` })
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
  const recu = await lirePlanRecu(id)
  if (recu) {
    await noter(supabase, recu.budget, [{ quoi: 'Plan refusé', avant: 'En attente', apres: 'Refusé', note: `Motif : ${motif}${detail ? `. ${detail}` : ''}` }])
    await notifier(supabase, recu.budget.client_id, { titre: 'Plan média refusé', detail: `Motif : ${motif}${detail ? `. ${detail}` : ''}. Corrigez le plan, puis renvoyez-le.`, lien: `/espace/clients/${recu.budget.client_id}/plan/${recu.budget.id}` })
  }
  revalidatePath('/', 'layout')
  redirect('/a-valider')
}

// ---------- Demandes d'une agence sur un plan accepté ----------

// J'accepte la demande d'une agence : chaque changement s'applique, et l'historique le garde.
// Budget : en dollars au prix du bon de commande (en ABO, réparti sur les ad sets) ; zone : sur la campagne et, pour Meta,
// sur les lieux de ses ad sets ; lien et créatif : sur chaque ad de la campagne ; pause et arrêt : comme mes actions.
export async function accepterDemandePlan(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const id = String(formData.get('demande_id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Cette demande est introuvable.' }
  const { data } = await supabase.from('demandes_plan').select('id,budget_id,etat,changements,justificatif,message,motif,repondu_le,created_at').eq('id', id).maybeSingle()
  if (!data) return { erreur: 'Cette demande est introuvable.' }
  const demande = typerDemande({ ...data, le: (data as { created_at: string }).created_at })
  if (demande.etat !== 'envoyee') return { erreur: 'Cette demande a déjà reçu une réponse.' }
  const budget = await lireBudget((data as { budget_id: string }).budget_id)
  if (!budget || budget.etat !== 'ouvert') return { erreur: 'Ce bon de commande n’est pas ouvert.' }
  const campagnes = await listerCampagnes(budget.id)
  const { dollars } = calculerBudget({ budget: budget.budget, commission_pct: budget.commission_pct, part_pct: budget.part_pct, taux: budget.taux, transaction_pct: budget.transaction_pct })
  const versUsd = (da: number) => (budget.budget > 0 ? Math.floor(((da * dollars) / budget.budget) * 100) / 100 : 0)

  // Tout se vérifie avant de toucher au plan : campagnes, budgets, total.
  const budgets = new Map(campagnes.map((c) => [c.id, c.budget_usd]))
  for (const ch of demande.changements) {
    const c = campagnes.find((x) => x.id === ch.campagne_id)
    if (!c) return { erreur: 'Une campagne de cette demande n’existe plus : refuse-la avec un motif.' }
    if (c.etat === 'terminee') return { erreur: `La campagne ${etiquette(c, campagnes)} est terminée : refuse cette demande avec un motif.` }
    if (ch.quoi === 'budget') {
      const nouveau = versUsd(Number(ch.apres))
      if (!(nouveau > 0)) return { erreur: 'Un budget de cette demande est illisible : refuse-la avec un motif.' }
      if (nouveau < depenseDe(c)) return { erreur: `La campagne ${etiquette(c, campagnes)} a déjà dépensé plus que ce budget : refuse cette demande avec un motif.` }
      budgets.set(c.id, nouveau)
    }
    if ((ch.quoi === 'lien' || ch.quoi === 'creatif') && !/^https:\/\/\S+$/i.test(String(ch.apres ?? ''))) return { erreur: 'Un lien de cette demande est illisible : refuse-la avec un motif.' }
    if (ch.quoi === 'pause' && c.etat !== 'encours') return { erreur: `La campagne ${etiquette(c, campagnes)} n’est plus en cours : refuse cette demande avec un motif.` }
  }
  if (cents([...budgets.values()].reduce((s, x) => s + x, 0)) > dollars) return { erreur: 'Avec ces budgets, le total dépasserait le bon de commande : refuse cette demande avec un motif.' }

  const notes: Note[] = []
  for (const ch of demande.changements) {
    const c = campagnes.find((x) => x.id === ch.campagne_id)!
    const etq = etiquette(c, campagnes)
    const quoi = `Demande acceptée : ${libelleChangement(ch.quoi, etq)}`
    if (ch.quoi === 'budget') {
      const nouveau = budgets.get(c.id)!
      if (c.mode === 'abo' && c.adsets.length) {
        // En ABO, le nouveau budget se répartit sur les ad sets comme avant ; le dernier prend le centime qui reste.
        const parts = c.adsets.map((a) => (c.budget_usd > 0 ? Math.floor(((a.budget_usd ?? 0) / c.budget_usd) * nouveau * 100) / 100 : Math.floor((nouveau / c.adsets.length) * 100) / 100))
        parts[parts.length - 1] = cents(nouveau - parts.slice(0, -1).reduce((s, x) => s + x, 0))
        for (const [j, a] of c.adsets.entries()) await supabase.from('adsets').update({ budget_usd: parts[j], objectif_calcule: objectifCalcule(parts[j], c.cout, c.cpm) }).eq('id', a.id)
        await supabase.from('campagnes').update({ budget_usd: nouveau, objectif_calcule: parts.reduce((s, x) => s + objectifCalcule(x, c.cout, c.cpm), 0) }).eq('id', c.id)
      } else await supabase.from('campagnes').update({ budget_usd: nouveau, objectif_calcule: objectifCalcule(nouveau, c.cout, c.cpm) }).eq('id', c.id)
      notes.push({ quoi, avant: enDinars(budget, c.budget_usd), apres: Number(ch.apres) }, { quoi: `Vrai budget de ${etq}`, avant: usd(c.budget_usd), apres: usd(nouveau), prive: true })
    } else if (ch.quoi === 'zone') {
      const zone = String(ch.apres ?? '').slice(0, 600)
      await supabase.from('campagnes').update({ zone }).eq('id', c.id)
      if (c.plateforme === 'Meta')
        for (const a of c.adsets) {
          const audience = { ...lireAudience(a.audience, zone), lieux: zone }
          await supabase.from('adsets').update({ audience, ciblage: resumeAudience(audience) }).eq('id', a.id)
        }
      notes.push({ quoi, avant: c.zone || '—', apres: zone })
    } else if (ch.quoi === 'lien') {
      const url = String(ch.apres)
      const type = typeDeLien(url)
      for (const a of c.adsets) await supabase.from('ads').update({ lien_url: url, lien_type: type }).eq('adset_id', a.id)
      notes.push({ quoi, avant: ch.avant === null ? '—' : String(ch.avant), apres: url })
    } else if (ch.quoi === 'creatif') {
      const url = String(ch.apres)
      for (const a of c.adsets) await supabase.from('ads').update({ drive_url: url, creatif: 'recu' }).eq('adset_id', a.id)
      notes.push({ quoi, avant: ch.avant === null ? '—' : String(ch.avant), apres: url })
    } else if (ch.quoi === 'pause') {
      await supabase.from('campagnes').update({ etat: 'pause' }).eq('id', c.id)
      notes.push({ quoi, avant: 'En cours', apres: 'En pause' })
    } else {
      const jour = aujourdhui()
      if (c.etat === 'alancer') await supabase.from('campagnes').update({ etat: 'terminee', arretee_le: jour }).eq('id', c.id)
      else {
        await supabase.from('campagnes').update({ etat: 'terminee', arretee_le: jour, fin: c.debut && c.debut > jour ? c.debut : jour }).eq('id', c.id)
        await ajusterTerminee(supabase, c)
      }
      notes.push({ quoi, avant: ETAT_LU[c.etat], apres: 'Terminée' })
    }
  }
  await supabase.from('demandes_plan').update({ etat: 'acceptee', repondu_le: new Date().toISOString() }).eq('id', demande.id)
  await noter(supabase, budget, notes)
  await notifier(supabase, budget.client_id, {
    titre: 'Demande acceptée',
    detail: notes.filter((n) => !n.prive).map((n) => `${n.quoi.replace('Demande acceptée : ', '').replace(/^./, (x) => x.toUpperCase())}.`).join(' '),
    lien: `/espace/clients/${budget.client_id}/plan/${budget.id}`,
  })
  revalidatePath('/', 'layout')
  redirect('/a-valider')
}

// Je refuse la demande d'une agence, toujours avec un motif : elle le lit dans l'historique de son plan.
export async function refuserDemandePlan(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const id = String(formData.get('demande_id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Cette demande est introuvable.' }
  const motif = texte(formData.get('motif'), 300).replace(/\s+/g, ' ')
  if (!motif) return { erreur: 'Écris le motif du refus : l’agence le reçoit.' }
  const { data, error } = await supabase.from('demandes_plan').update({ etat: 'refusee', motif, repondu_le: new Date().toISOString() }).eq('id', id).eq('etat', 'envoyee').select('budget_id,changements')
  if (error || !data?.length) return { erreur: 'La demande n’a pas pu être refusée. Elle a peut-être déjà reçu une réponse.' }
  const ligne = data[0] as { budget_id: string; changements: unknown }
  const budget = await lireBudget(ligne.budget_id)
  if (budget) {
    const campagnes = await listerCampagnes(budget.id)
    const demande = typerDemande({ changements: ligne.changements })
    await noter(
      supabase,
      budget,
      demande.changements.map((ch, i) => {
        const c = campagnes.find((x) => x.id === ch.campagne_id)
        return { quoi: `Demande refusée : ${libelleChangement(ch.quoi, c ? etiquette(c, campagnes) : 'une campagne')}`, avant: ch.avant, apres: ch.apres, note: i === 0 ? `Motif : ${motif}` : '' }
      }),
    )
    await notifier(supabase, budget.client_id, { titre: 'Demande refusée', detail: `Motif : ${motif}`, lien: `/espace/clients/${budget.client_id}/plan/${budget.id}` })
  }
  revalidatePath('/', 'layout')
  redirect('/a-valider')
}


// ---------- Dupliquer un ad set ou un ad, en plusieurs copies (comme « Dupliquer » de Meta) ----------

export async function dupliquerDansPlan(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const campagne = await lireCampagne(String(formData.get('campagne_id') ?? ''))
  if (!campagne) return { erreur: 'Cette campagne est introuvable.', valeurs }
  if (campagne.etat === 'terminee') return { erreur: 'Cette campagne est terminée : elle ne se modifie plus.', valeurs }
  const budget = await lireBudget(campagne.budget_id)
  if (!budget) return { erreur: 'Ce budget est introuvable.', valeurs }
  const quoi = String(formData.get('quoi') ?? '')
  const id = String(formData.get('id') ?? '')
  const copies = Math.floor(Number(formData.get('copies') ?? 0))
  if (!Number.isFinite(copies) || copies < 1 || copies > 20) return { erreur: 'Choisis entre 1 et 20 copies.', valeurs, champ: 'copies' }
  const [maxAdsets, maxAds] = limiteDe((await lireProfil()).limites_ads, campagne.plateforme)

  if (quoi === 'adset') {
    const source = campagne.adsets.find((a) => a.id === id)
    if (!source) return { erreur: 'Cet ad set est introuvable.', valeurs }
    if (maxAdsets !== null && campagne.adsets.length + copies > maxAdsets)
      return { erreur: `Ta limite est de ${maxAdsets} ad sets pour ${campagne.plateforme} : il en reste ${Math.max(0, maxAdsets - campagne.adsets.length)} à ajouter.`, valeurs, champ: 'copies' }
    // En ABO, chaque copie reprend le budget de l'ad set : il faut qu'il reste assez sur le bon de commande.
    if (campagne.mode === 'abo') {
      const besoin = cents((source.budget_usd ?? 0) * copies)
      const reste = resteARepartir(budget, await listerCampagnes(budget.id))
      if (besoin > reste) return { erreur: `${copies} copies demandent ${usd(besoin)}, il reste ${usd(Math.max(reste, 0))} sur ce budget.`, valeurs, champ: 'copies' }
    }
    let ordre = Math.max(0, ...campagne.adsets.map((a) => a.ordre))
    for (let n = 0; n < copies; n++) {
      ordre += 1
      const { data: copie, error } = await supabase
        .from('adsets')
        .insert({
          campagne_id: campagne.id,
          ordre,
          ciblage: source.ciblage,
          budget_usd: source.budget_usd,
          objectif_calcule: source.objectif_calcule,
          ...(source.audience ? { audience: source.audience } : {}),
          ...(source.placements ? { placements: source.placements } : {}),
        })
        .select('id')
        .single()
      if (error || !copie) return { erreur: `La copie s’est arrêtée après ${n} ad set${n > 1 ? 's' : ''}. Réessaie.`, valeurs }
      if (source.ads.length)
        await supabase.from('ads').insert(source.ads.map((x) => ({ adset_id: copie.id, ordre: x.ordre, lien_type: x.lien_type, lien_url: x.lien_url, drive_url: x.drive_url, creatif: x.creatif, texte: x.texte ?? '', titre: x.titre ?? '' })))
    }
    await totaliserAbo(supabase, campagne.id)
  } else if (quoi === 'ad') {
    const adset = campagne.adsets.find((a) => a.ads.some((x) => x.id === id))
    const source = adset?.ads.find((x) => x.id === id)
    if (!adset || !source) return { erreur: 'Cet ad est introuvable.', valeurs }
    if (maxAds !== null && adset.ads.length + copies > maxAds)
      return { erreur: `Ta limite est de ${maxAds} ads par ad set pour ${campagne.plateforme} : il en reste ${Math.max(0, maxAds - adset.ads.length)} à ajouter.`, valeurs, champ: 'copies' }
    const depart = Math.max(0, ...adset.ads.map((x) => x.ordre))
    const { error } = await supabase.from('ads').insert(
      Array.from({ length: copies }, (_, n) => ({ adset_id: adset.id, ordre: depart + n + 1, lien_type: source.lien_type, lien_url: source.lien_url, drive_url: source.drive_url, creatif: source.creatif, texte: source.texte ?? '', titre: source.titre ?? '' })),
    )
    if (error) return { erreur: 'Les copies n’ont pas pu être créées. Réessaie.', valeurs }
  } else return { erreur: 'Rien à dupliquer.', valeurs }

  const etq = etiquette(campagne, await listerCampagnes(budget.id))
  await noter(supabase, budget, [{ quoi: `${quoi === 'adset' ? 'Ad set dupliqué' : 'Ad dupliqué'} (${copies} ${copies > 1 ? 'copies' : 'copie'}) : ${etq}`, apres: `${copies}` }])
  revalidatePath('/clients', 'layout')
  redirect(suite(formData, pageDetail(budget)))
}

// Relancer une campagne terminée (Media planning) : une nouvelle campagne, liée au même bon de commande et à l'ancienne,
// reprend ses ad sets et ses ads, avec un budget pris dans le reste à répartir. Sans date de fin : c'est moi qui arrête.
// Elle part « À lancer » et refait le parcours : planning → brouillon sur Meta → Media buying → publier.
export async function relancerTerminee(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const ancienne = await lireCampagne(String(formData.get('id') ?? ''))
  if (!ancienne || ancienne.etat !== 'terminee') return { erreur: 'Seule une campagne terminée se relance d’ici.', valeurs }
  const budget = await lireBudget(ancienne.budget_id)
  if (!budget) return { erreur: 'Ce bon de commande est introuvable.', valeurs }
  if (budget.etat !== 'ouvert') return { erreur: 'Ce bon de commande est fermé : rouvre-le avant de relancer.', valeurs }
  const campagnes = await listerCampagnes(budget.id)
  const reste = resteARepartir(budget, campagnes)
  const marge = margeDe(budget)
  if (cents(reste + marge) <= 0) return { erreur: 'Il ne reste rien à répartir sur ce bon de commande.', valeurs }
  const montant = lireCentimes(formData.get('budget_usd'))
  if (montant <= 0) return { erreur: 'Saisis le budget de la nouvelle campagne.', valeurs, champ: 'budget_usd' }
  if (montant > cents(reste + marge)) return { erreur: `Il reste ${usd(reste)} à répartir sur ce bon de commande.`, valeurs, champ: 'budget_usd' }
  const debut = date(formData.get('debut'))
  if (!debut) return { erreur: 'Choisis la date de début.', valeurs, champ: 'debut' }
  const abo = ancienne.mode === 'abo'
  // En ABO, le budget se partage entre les ad sets comme dans l'ancienne.
  const total = ancienne.adsets.reduce((s, a) => s + (a.budget_usd ?? 0), 0)
  const parts = ancienne.adsets.map((a) => (abo ? (total > 0 ? cents((montant * (a.budget_usd ?? 0)) / total) : cents(montant / Math.max(1, ancienne.adsets.length))) : null))
  const ordre = Math.max(0, ...campagnes.map((c) => c.ordre)) + 1
  const client = await lireClient(budget.client_id)
  // Une campagne au prix client se relance à son prix : son coût en dollars en est tiré, et son objectif dessus.
  const prixAncien = prixDe(ancienne)
  const cout = prixAncien ? coutDuPrix(prixAncien, tauxClient(budget)) || ancienne.cout : ancienne.cout
  const { data: creee, error } = await supabase
    .from('campagnes')
    .insert({
      budget_id: budget.id,
      ordre,
      nom: nomCampagne(clientEtBudget(client?.nom ?? '', nomBudget(budget)), debut, ancienne.plateforme, ancienne.objectif, ordre),
      plateforme: ancienne.plateforme,
      objectif: ancienne.objectif,
      zone: ancienne.zone,
      ...(ancienne.lieu !== undefined ? { lieu: ancienne.lieu } : {}),
      compte_id: ancienne.compte_id,
      mode: ancienne.mode,
      budget_usd: montant,
      cout,
      ...(prixAncien ? { prix_client: prixAncien } : {}),
      cpm: ancienne.cpm,
      objectif_calcule: objectifCalcule(montant, cout, ancienne.cpm),
      debut,
      fin: null,
      relance_de: ancienne.id,
    })
    .select('id')
    .single()
  if (error || !creee) return { erreur: 'La nouvelle campagne n’a pas pu être créée. Réessaie.', valeurs }
  for (const [i, a] of ancienne.adsets.entries()) {
    const { data: adset } = await supabase
      .from('adsets')
      .insert({
        campagne_id: creee.id,
        ordre: a.ordre,
        ciblage: a.ciblage,
        budget_usd: parts[i],
        objectif_calcule: parts[i] === null ? null : objectifCalcule(parts[i] ?? 0, cout, ancienne.cpm),
        ...(a.audience ? { audience: a.audience } : {}),
        ...(a.placements ? { placements: a.placements } : {}),
      })
      .select('id')
      .single()
    if (adset && a.ads.length)
      await supabase.from('ads').insert(
        a.ads.map((x) => ({ adset_id: adset.id, ordre: x.ordre, lien_type: x.lien_type, lien_url: x.lien_url, drive_url: x.drive_url, creatif: x.creatif, texte: x.texte ?? '', titre: x.titre ?? '', cta: x.cta ?? '', format: x.format ?? 'unique', ...(x.meta_media ? { meta_media: x.meta_media } : {}) })),
      )
  }
  await noter(supabase, budget, [{ quoi: `Campagne relancée : ${etiquette(ancienne, campagnes)} → campagne ${ordre}`, apres: usd(montant) }])
  revalidatePath('/', 'layout')
  redirect('/media-planning')
}

// ---------- Media buying : attribuer une campagne créée directement chez Meta ----------

// L'objectif de Rubis le plus proche de celui de Meta.
const retourAttribuer = (meta: string, erreur: string): never => redirect(`/media-buying/attribuer?meta=${meta}&erreur=${encodeURIComponent(erreur)}`)

// À un bon de commande (ou un budget payé d'avance) : une campagne du plan naît, reliée à celle de Meta et déjà publiée.
// Son budget sort du reste à répartir ; Rubis renomme la campagne chez Meta (Client_BC_date_Meta_Objectif_n).
export async function attribuerMetaAuBudget(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const meta = String(formData.get('meta') ?? '')
  if (!/^\d{1,32}$/.test(meta)) redirect('/media-buying')
  const { data: m } = await supabase.from('meta_campagnes').select('id').eq('id', meta).maybeSingle()
  if (!m) redirect('/media-buying')
  const r = await attribuerUne(supabase, moi, meta, String(formData.get('budget_id') ?? ''), lireCentimes(formData.get('budget_usd')), Number(formData.get('depense') ?? 0) || 0, Number(formData.get('resultats') ?? 0) || 0)
  if ('probleme' in r) retourAttribuer(meta, r.probleme)
  revalidatePath('/', 'layout')
  redirect(`/media-buying?attribuee=${'renommee' in r && r.renommee ? 'renommee' : 'ok'}`)
}

// Le cœur de l'attribution, pour une campagne comme pour un lot : la campagne du plan naît, et Meta prend son nom Rubis.
type Base = Awaited<ReturnType<typeof utilisateur>>['supabase']
async function attribuerUne(supabase: Base, moi: string, meta: string, budgetId: string, montant: number, depense: number, resultats: number): Promise<{ renommee: boolean } | { probleme: string }> {
  const { data: m } = await supabase.from('meta_campagnes').select('id,compte_id,nom,objectif,etat,debut,fin,cree_le').eq('id', meta).maybeSingle()
  if (!m) return { probleme: 'Cette campagne n’est plus dans Rubis.' }
  if ((await campagnesDeLaLlc()).has(meta)) return { probleme: 'Cette campagne est attribuée à un client de la LLC.' }
  const { data: deja } = await supabase.from('campagnes').select('id').eq('meta_campagne_id', meta).maybeSingle()
  if (deja) return { probleme: 'Cette campagne est déjà attribuée.' }
  const budget = await lireBudget(budgetId)
  if (!budget || budget.etat !== 'ouvert') return { probleme: 'Choisis un bon de commande ouvert.' }
  const b = budget as Budget
  const { data: compteMeta } = await supabase.from('meta_comptes').select('compte_pub_id').eq('id', m.compte_id).maybeSingle()
  const comptePub = compteMeta?.compte_pub_id ? (await listerComptesPub()).find((c) => c.id === compteMeta.compte_pub_id) : undefined
  if (!comptePub) return { probleme: 'Ce compte de Meta n’est relié à aucun compte pub de Rubis : relie-le dans Mes informations, Meta.' }
  const campagnes = await listerCampagnes(b.id)
  const reste = resteARepartir(b, campagnes)
  if (montant <= 0) return { probleme: 'Saisis le budget réservé pour cette campagne.' }
  if (montant > cents(reste + margeDe(b))) return { probleme: `Il reste ${usd(Math.max(reste, 0))} à répartir sur ${nomBudget(b)}.` }
  if (montant + 0.005 < depense) return { probleme: `Elle a déjà dépensé ${usd(depense)} : réserve au moins ce montant.` }
  // L'objectif du plan : celui de la campagne chez Meta, précisé par le genre de résultat que Meta compte (appels, personnes touchées…).
  const { data: total } = await supabase.from('meta_totaux').select('resultat_type').eq('niveau', 'campagne').eq('id', meta).maybeSingle()
  const objectif = objectifDeMeta(m.objectif, (total as { resultat_type?: string | null } | null)?.resultat_type)
  const jour = aujourdhui()
  const { data: reglage } = await supabase.from('couts_periode').select('cout').eq('compte_id', comptePub.id).eq('objectif', objectif.nom).eq('trimestre', trimestreDe(jour)).maybeSingle()
  // Sans coût réglé pour la période : le coût réel de la campagne jusqu'ici.
  const reel = depense > 0 && resultats > 0 ? (objectif.cpm ? (depense / resultats) * 1000 : depense / resultats) : 0
  const cout = reglage ? Number(reglage.cout) : reel > 0 ? Math.round(reel * 10000) / 10000 : 1
  const ordre = Math.max(0, ...campagnes.map((c) => c.ordre)) + 1
  const client = await lireClient(b.client_id)
  const debut = (m.debut ?? m.cree_le ?? '').slice(0, 10) || jour
  // Déjà finie chez Meta (Ahmad, 17/12/2026) : supprimée ou archivée, ou sa date de fin est passée. C'est de l'histoire :
  // elle arrive « Terminée » avec ses vraies dates (son dernier jour de dépense s'il vient avant la fin prévue), son nom
  // Rubis porte sa date de début, et son nom chez Meta ne change pas.
  const finPrevue = (m.fin ?? '').slice(0, 10)
  const finie = ['DELETED', 'ARCHIVED'].includes(m.etat) || Boolean(finPrevue && finPrevue < jour)
  let finReelle: string | null = null
  if (finie) {
    const { data: dernier } = await supabase.from('meta_jours').select('jour').eq('campagne_id', meta).gt('depense', 0).order('jour', { ascending: false }).limit(1).maybeSingle()
    const vu = String((dernier as { jour?: string } | null)?.jour ?? '')
    const fini = vu && (!finPrevue || vu < finPrevue) ? vu : finPrevue || vu || jour
    finReelle = fini < debut ? debut : fini
  }
  const nom = nomCampagne(clientEtBudget(client?.nom ?? '', nomBudget(b)), finie ? debut : jour, 'Meta', objectif.nom, ordre)
  const etat = finie ? 'terminee' : m.etat === 'ACTIVE' ? 'encours' : 'pause'
  const { error } = await supabase.from('campagnes').insert({
    budget_id: b.id,
    ordre,
    nom,
    plateforme: 'Meta',
    objectif: objectif.nom,
    zone: '',
    compte_id: comptePub.id,
    mode: 'cbo',
    budget_usd: montant,
    cout,
    cpm: objectif.cpm,
    objectif_calcule: objectifCalcule(montant, cout, objectif.cpm),
    debut,
    fin: finReelle,
    etat,
    lancee_le: debut,
    ...(finie ? { arretee_le: finReelle } : {}),
    meta_campagne_id: meta,
    meta_publiee_le: new Date().toISOString(),
  })
  if (error) return { probleme: 'L’attribution n’a pas pu être enregistrée. Réessaie.' }
  await supabase.from('meta_internes').delete().eq('meta_campagne_id', meta)
  await supabase.from('meta_clients').delete().eq('meta_campagne_id', meta)
  if (finie) {
    // Comme toute campagne terminée : elle ne garde que ce qu'elle a dépensé, le reste redevient à répartir.
    const { data: nee } = await supabase.from('campagnes').select('id').eq('meta_campagne_id', meta).maybeSingle()
    const rangee = nee ? await lireCampagne(nee.id) : null
    // Sans chiffres lus chez Meta, le budget réservé reste tel quel.
    if (rangee && depenseDe(rangee) > 0) await ajusterTerminee(supabase, rangee)
    await noter(supabase, b, [{ quoi: `Campagne de Meta déjà finie, attribuée : ${m.nom} (son nom chez Meta ne change pas)`, apres: usd(rangee && depenseDe(rangee) > 0 ? depenseDe(rangee) : montant), prive: true }])
    return { renommee: false }
  }
  // Le nom suit chez Meta. Si Meta refuse, l'attribution reste faite : seul le nom ne change pas.
  const jeton = await jetonMeta(moi)
  let renommee = false
  if (jeton)
    try {
      await appelerMeta(meta, { name: nom }, { jeton, methode: 'POST' })
      await supabase.from('meta_campagnes').update({ nom }).eq('id', meta)
      renommee = true
    } catch {}
  await noter(supabase, b, [{ quoi: `Campagne de Meta attribuée : ${m.nom} → ${nom}`, apres: usd(montant), prive: true }])
  return { renommee }
}

// Attribuer en lot (ligne 10, maquette validée le 15/12/2026) : les campagnes cochées, chacune à son bon de commande, d'un coup.
// La dépense et les résultats se relisent dans Rubis : rien de ce qui compte ne vient du navigateur.
export async function attribuerEnLot(lignes: { meta: string; budget: string; montant: number }[]): Promise<{ faites: number; problemes: string[] }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { faites: 0, problemes: [SESSION] }
  const propres = (Array.isArray(lignes) ? lignes : []).filter((l) => l && /^\d{1,32}$/.test(String(l.meta)) && estIdentifiant(String(l.budget)) && Number.isFinite(Number(l.montant))).slice(0, 200)
  let faites = 0
  const problemes: string[] = []
  for (const l of propres) {
    const lue = await lireCampagneMeta(String(l.meta))
    if (!lue) {
      problemes.push('Une campagne n’est plus dans Rubis.')
      continue
    }
    const t = lue.campagne.totaux
    const depense = t ? (lue.campagne.compte.devise === 'USD' ? t.depense : (t.dollars ?? 0)) : 0
    const r = await attribuerUne(supabase, moi, String(l.meta), String(l.budget), cents(Number(l.montant)), depense, t?.resultats ?? 0)
    if ('probleme' in r) problemes.push(`${lue.campagne.nom} : ${r.probleme}`)
    else faites += 1
  }
  revalidatePath('/', 'layout')
  return { faites, problemes }
}

// « À moi (interne) » pour les campagnes cochées : comptées en dépense, jamais facturées.
export async function attribuerEnLotInterne(metas: string[]): Promise<{ faites: number; problemes: string[] }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { faites: 0, problemes: [SESSION] }
  const ids = [...new Set((Array.isArray(metas) ? metas : []).map(String).filter((m) => /^\d{1,32}$/.test(m)))].slice(0, 200)
  if (ids.length === 0) return { faites: 0, problemes: [] }
  // Seulement des campagnes à moi, et pas encore attribuées à un bon de commande.
  const [{ data: miennes }, { data: prises }] = await Promise.all([supabase.from('meta_campagnes').select('id').in('id', ids), supabase.from('campagnes').select('meta_campagne_id').in('meta_campagne_id', ids)])
  const deja = new Set(((prises ?? []) as { meta_campagne_id: string }[]).map((x) => x.meta_campagne_id))
  const llc = await campagnesDeLaLlc()
  const bonnes = ((miennes ?? []) as { id: string }[]).map((x) => x.id).filter((id) => !deja.has(id) && !llc.has(id))
  if (bonnes.length === 0) return { faites: 0, problemes: ['Ces campagnes sont déjà attribuées.'] }
  const { error } = await supabase.from('meta_internes').upsert(bonnes.map((id) => ({ meta_campagne_id: id })), { onConflict: 'user_id,meta_campagne_id' })
  if (error) return { faites: 0, problemes: ['L’attribution n’a pas pu être enregistrée. Réessaie.'] }
  await supabase.from('meta_clients').delete().in('meta_campagne_id', bonnes)
  revalidatePath('/', 'layout')
  return { faites: bonnes.length, problemes: [] }
}

// À moi (interne) : comptée en dépense, jamais facturée. Elle sort des « Non attribuées ».
export async function attribuerMetaInterne(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const meta = String(formData.get('meta') ?? '')
  if (!/^\d{1,32}$/.test(meta)) redirect('/media-buying')
  if ((await campagnesDeLaLlc()).has(meta)) retourAttribuer(meta, 'Cette campagne est attribuée à un client de la LLC.')
  const { error } = await supabase.from('meta_internes').upsert({ meta_campagne_id: meta }, { onConflict: 'user_id,meta_campagne_id' })
  if (error) retourAttribuer(meta, 'L’attribution n’a pas pu être enregistrée. Réessaie.')
  await supabase.from('meta_clients').delete().eq('meta_campagne_id', meta)
  revalidatePath('/', 'layout')
  redirect('/media-buying?attribuee=interne')
}

// À un client, sans bon de commande (Ahmad, 17/12/2026) : elle va chez ce client, sans montant ni plan, et rien ne change chez
// Meta. Elle sort des « Non attribuées ».
export async function rattacherMetaClient(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const meta = String(formData.get('meta') ?? '')
  const client = String(formData.get('client_id') ?? '')
  if (!/^\d{1,32}$/.test(meta)) redirect('/media-buying')
  if (!estIdentifiant(client)) retourAttribuer(meta, 'Choisis le client.')
  const [{ data: m }, { data: deja }] = await Promise.all([
    supabase.from('meta_campagnes').select('id').eq('id', meta).maybeSingle(),
    supabase.from('campagnes').select('id').eq('meta_campagne_id', meta).maybeSingle(),
  ])
  if (!m) redirect('/media-buying')
  if (deja) retourAttribuer(meta, 'Cette campagne est déjà attribuée à un bon de commande.')
  if ((await campagnesDeLaLlc()).has(meta)) retourAttribuer(meta, 'Cette campagne est attribuée à un client de la LLC.')
  const { error } = await supabase.from('meta_clients').upsert({ meta_campagne_id: meta, client_id: client }, { onConflict: 'user_id,meta_campagne_id' })
  if (error) retourAttribuer(meta, 'Le rattachement n’a pas pu être enregistré. Réessaie.')
  await supabase.from('meta_internes').delete().eq('meta_campagne_id', meta)
  revalidatePath('/', 'layout')
  redirect('/media-buying?attribuee=rattachee')
}

export async function retirerRattachement(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const meta = String(formData.get('meta') ?? '')
  if (!/^\d{1,32}$/.test(meta)) redirect('/media-buying')
  await supabase.from('meta_clients').delete().eq('meta_campagne_id', meta)
  revalidatePath('/', 'layout')
  redirect(`/media-buying/attribuer?meta=${meta}`)
}

export async function retirerInterne(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const meta = String(formData.get('meta') ?? '')
  await supabase.from('meta_internes').delete().eq('meta_campagne_id', meta)
  revalidatePath('/', 'layout')
  redirect(`/media-buying/attribuer?meta=${meta}`)
}

// ---------- Media buying, onglet TikTok : attribuer une campagne créée directement chez TikTok (24/12/2026) ----------

const retourAttribuerTiktok = (tiktok: string, erreur: string): never => redirect(`/media-buying/attribuer-tiktok?tiktok=${tiktok}&erreur=${encodeURIComponent(erreur)}`)
const CHAMPS_TIKTOK = 'depense,impressions,couverture,clics,lectures,vues_2s,vues_6s,jaime,commentaires,partages,visites_profil,conversions'

// À un bon de commande (ou un budget payé d'avance), comme pour Meta : une campagne du plan naît, reliée à celle de TikTok et
// déjà publiée, avec un ad set et un ad où arrivent ses chiffres. Son budget sort du reste à répartir ; Rubis la renomme chez
// TikTok (Client_BC_date_TikTok_Objectif_n). La dépense et les résultats se relisent ici, rien ne vient du navigateur.
export async function attribuerTiktokAuBudget(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const tiktok = String(formData.get('tiktok') ?? '')
  if (!/^\d{1,32}$/.test(tiktok)) redirect('/media-buying?plateforme=tiktok')
  const r = await attribuerUneTiktok(supabase, moi, tiktok, String(formData.get('budget_id') ?? ''), lireCentimes(formData.get('budget_usd')))
  if ('probleme' in r) retourAttribuerTiktok(tiktok, r.probleme)
  revalidatePath('/', 'layout')
  redirect(`/media-buying?plateforme=tiktok&attribuee=${'renommee' in r && r.renommee ? 'renommee' : 'ok'}`)
}

async function attribuerUneTiktok(supabase: Base, moi: string, tiktok: string, budgetId: string, montant: number): Promise<{ renommee: boolean } | { probleme: string }> {
  const { data: t } = await supabase.from('tiktok_campagnes').select('id,compte_id,nom,objectif,etat,statut,cree_le').eq('id', tiktok).maybeSingle()
  if (!t) return { probleme: 'Cette campagne n’est plus dans Rubis.' }
  const { data: deja } = await supabase.from('campagnes').select('id').eq('tiktok_campagne_id', tiktok).maybeSingle()
  if (deja) return { probleme: 'Cette campagne est déjà attribuée.' }
  const budget = await lireBudget(budgetId)
  if (!budget || budget.etat !== 'ouvert') return { probleme: 'Choisis un bon de commande ouvert.' }
  const b = budget as Budget
  const { data: compteTt } = await supabase.from('tiktok_comptes').select('compte_pub_id,devise').eq('id', t.compte_id).maybeSingle()
  const comptePub = compteTt?.compte_pub_id ? (await listerComptesPub()).find((c) => c.id === compteTt.compte_pub_id) : undefined
  if (!comptePub) return { probleme: 'Ce compte de TikTok n’est relié à aucun compte pub de Rubis : relie-le dans Mes informations, TikTok.' }
  const { data: lus } = await supabase.from('tiktok_totaux').select(CHAMPS_TIKTOK).eq('niveau', 'campagne').eq('id', tiktok).maybeSingle()
  const totaux = Object.fromEntries([['id', tiktok], ['compte_id', t.compte_id], ...CHAMPS_TIKTOK.split(',').map((k) => [k, Number((lus as Record<string, unknown> | null)?.[k] ?? 0)])]) as TotauxCampagneTiktok
  // La dépense en dollars : hors dollar, au taux du compte pub de Rubis relié.
  const taux = compteTt?.devise && compteTt.devise !== 'USD' ? Number(comptePub.taux_dollar ?? 0) : 0
  const depense = cents(taux > 0 ? totaux.depense / taux : totaux.depense)
  const campagnes = await listerCampagnes(b.id)
  const reste = resteARepartir(b, campagnes)
  if (montant <= 0) return { probleme: 'Saisis le budget réservé pour cette campagne.' }
  if (montant > cents(reste + margeDe(b))) return { probleme: `Il reste ${usd(Math.max(reste, 0))} à répartir sur ${nomBudget(b)}.` }
  if (montant + 0.005 < depense) return { probleme: `Elle a déjà dépensé ${usd(depense)} : réserve au moins ce montant.` }
  // L'objectif du plan : celui de la campagne chez TikTok. Son coût : celui réglé pour la période, sinon son coût réel.
  const objectif = objectifDeTiktok(t.objectif)
  const resultats = resultatTiktok(objectif.nom, totaux).valeur
  const jour = aujourdhui()
  const { data: reglage } = await supabase.from('couts_periode').select('cout').eq('compte_id', comptePub.id).eq('objectif', objectif.nom).eq('trimestre', trimestreDe(jour)).maybeSingle()
  const reel = depense > 0 && resultats > 0 ? (objectif.cpm ? (depense / resultats) * 1000 : depense / resultats) : 0
  const cout = reglage ? Number(reglage.cout) : reel > 0 ? Math.round(reel * 10000) / 10000 : 1
  const ordre = Math.max(0, ...campagnes.map((c) => c.ordre)) + 1
  const client = await lireClient(b.client_id)
  const debut = (t.cree_le ?? '').slice(0, 10) || jour
  // Déjà finie chez TikTok (supprimée, ou sa diffusion est terminée) : elle arrive « Terminée » avec ses vraies dates (son
  // dernier jour de dépense), son nom Rubis porte sa date de début, et son nom chez TikTok ne change pas.
  const st = String(t.statut ?? '').toUpperCase()
  const finie = t.etat === 'DELETE' || st.includes('DELETE') || /_DONE$|TIME_DONE/.test(st)
  let finReelle: string | null = null
  if (finie) {
    const { data: dernier } = await supabase.from('tiktok_jours').select('jour').eq('campagne_id', tiktok).gt('depense', 0).order('jour', { ascending: false }).limit(1).maybeSingle()
    const vu = String((dernier as { jour?: string } | null)?.jour ?? '')
    finReelle = (vu || jour) < debut ? debut : vu || jour
  }
  const nom = nomCampagne(clientEtBudget(client?.nom ?? '', nomBudget(b)), finie ? debut : jour, 'TikTok', objectif.nom, ordre)
  const etat = finie ? 'terminee' : t.etat === 'ENABLE' ? 'encours' : 'pause'
  const { data: nee, error } = await supabase
    .from('campagnes')
    .insert({
      budget_id: b.id,
      ordre,
      nom,
      plateforme: 'TikTok',
      objectif: objectif.nom,
      zone: '',
      compte_id: comptePub.id,
      mode: 'cbo',
      budget_usd: montant,
      cout,
      cpm: objectif.cpm,
      objectif_calcule: objectifCalcule(montant, cout, objectif.cpm),
      debut,
      fin: finReelle,
      etat,
      lancee_le: debut,
      ...(finie ? { arretee_le: finReelle } : {}),
      tiktok_campagne_id: tiktok,
      tiktok_publiee_le: new Date().toISOString(),
    })
    .select('id')
    .single()
  if (error || !nee) return { probleme: 'L’attribution n’a pas pu être enregistrée. Réessaie.' }
  // Ses chiffres arrivent sur un ad set et un ad (comme une campagne reliée) : la lecture de TikTok les tient à jour.
  const adset = await supabase.from('adsets').insert({ campagne_id: nee.id, ordre: 1, ciblage: '', budget_usd: null, objectif_calcule: null }).select('id').single()
  const ad = adset.data ? await supabase.from('ads').insert({ adset_id: (adset.data as { id: string }).id, ordre: 1, lien_type: 'aucun', lien_url: '', drive_url: '', creatif: 'valide' }) : null
  if (adset.error || !ad || ad.error) {
    await supabase.from('campagnes').delete().eq('id', nee.id)
    return { probleme: 'L’attribution n’a pas pu être enregistrée en entier : rien n’a été gardé. Réessaie.' }
  }
  await supabase.from('tiktok_internes').delete().eq('tiktok_campagne_id', tiktok)
  await supabase.from('tiktok_clients').delete().eq('tiktok_campagne_id', tiktok)
  await synchroniserCampagnesTiktok(moi, [nee.id]).catch(() => null)
  if (finie) {
    // Comme toute campagne terminée : elle ne garde que ce qu'elle a dépensé, le reste redevient à répartir.
    const rangee = await lireCampagne(nee.id)
    if (rangee && depenseDe(rangee) > 0) await ajusterTerminee(supabase, rangee)
    await noter(supabase, b, [{ quoi: `Campagne de TikTok déjà finie, attribuée : ${t.nom} (son nom chez TikTok ne change pas)`, apres: usd(rangee && depenseDe(rangee) > 0 ? depenseDe(rangee) : montant), prive: true }])
    return { renommee: false }
  }
  // Le nom suit chez TikTok. Si TikTok refuse, l'attribution reste faite : seul le nom ne change pas.
  const jeton = await jetonTiktok(moi)
  let renommee = false
  if (jeton)
    try {
      await appelerTiktok('/campaign/update/', { advertiser_id: t.compte_id, campaign_id: tiktok, campaign_name: nom }, jeton, 'POST')
      await adminClient().from('tiktok_campagnes').update({ nom }).eq('user_id', moi).eq('id', tiktok)
      renommee = true
    } catch {}
  await noter(supabase, b, [{ quoi: `Campagne de TikTok attribuée : ${t.nom} → ${nom}`, apres: usd(montant), prive: true }])
  return { renommee }
}

// À moi (interne) : comptée en dépense, jamais facturée. Elle sort des « Non attribuées ».
export async function attribuerTiktokInterne(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const tiktok = String(formData.get('tiktok') ?? '')
  if (!/^\d{1,32}$/.test(tiktok)) redirect('/media-buying?plateforme=tiktok')
  const [{ data: t }, { data: deja }] = await Promise.all([
    supabase.from('tiktok_campagnes').select('id').eq('id', tiktok).maybeSingle(),
    supabase.from('campagnes').select('id').eq('tiktok_campagne_id', tiktok).maybeSingle(),
  ])
  if (!t) redirect('/media-buying?plateforme=tiktok')
  if (deja) retourAttribuerTiktok(tiktok, 'Cette campagne est déjà attribuée à un bon de commande.')
  const { error } = await supabase.from('tiktok_internes').upsert({ tiktok_campagne_id: tiktok }, { onConflict: 'user_id,tiktok_campagne_id' })
  if (error) retourAttribuerTiktok(tiktok, 'L’attribution n’a pas pu être enregistrée. Réessaie.')
  await supabase.from('tiktok_clients').delete().eq('tiktok_campagne_id', tiktok)
  revalidatePath('/', 'layout')
  redirect('/media-buying?plateforme=tiktok&attribuee=interne')
}

// À un client, sans bon de commande : elle va chez ce client, sans montant ni plan, et rien ne change chez TikTok.
export async function rattacherTiktokClient(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const tiktok = String(formData.get('tiktok') ?? '')
  const client = String(formData.get('client_id') ?? '')
  if (!/^\d{1,32}$/.test(tiktok)) redirect('/media-buying?plateforme=tiktok')
  if (!estIdentifiant(client)) retourAttribuerTiktok(tiktok, 'Choisis le client.')
  const [{ data: t }, { data: deja }] = await Promise.all([
    supabase.from('tiktok_campagnes').select('id').eq('id', tiktok).maybeSingle(),
    supabase.from('campagnes').select('id').eq('tiktok_campagne_id', tiktok).maybeSingle(),
  ])
  if (!t) redirect('/media-buying?plateforme=tiktok')
  if (deja) retourAttribuerTiktok(tiktok, 'Cette campagne est déjà attribuée à un bon de commande.')
  const { error } = await supabase.from('tiktok_clients').upsert({ tiktok_campagne_id: tiktok, client_id: client }, { onConflict: 'user_id,tiktok_campagne_id' })
  if (error) retourAttribuerTiktok(tiktok, 'Le rattachement n’a pas pu être enregistré. Réessaie.')
  await supabase.from('tiktok_internes').delete().eq('tiktok_campagne_id', tiktok)
  revalidatePath('/', 'layout')
  redirect('/media-buying?plateforme=tiktok&attribuee=rattachee')
}

export async function retirerRattachementTiktok(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const tiktok = String(formData.get('tiktok') ?? '')
  if (!/^\d{1,32}$/.test(tiktok)) redirect('/media-buying?plateforme=tiktok')
  await supabase.from('tiktok_clients').delete().eq('tiktok_campagne_id', tiktok)
  revalidatePath('/', 'layout')
  redirect(`/media-buying/attribuer-tiktok?tiktok=${tiktok}`)
}

export async function retirerInterneTiktok(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const tiktok = String(formData.get('tiktok') ?? '')
  if (!/^\d{1,32}$/.test(tiktok)) redirect('/media-buying?plateforme=tiktok')
  await supabase.from('tiktok_internes').delete().eq('tiktok_campagne_id', tiktok)
  revalidatePath('/', 'layout')
  redirect(`/media-buying/attribuer-tiktok?tiktok=${tiktok}`)
}

// ---------- Résultats réels (ligne 8) : les rendez-vous, les ventes et le chiffre d'affaires d'un mois ----------

// Un nombre entier saisi (« 38 000 000 »), sans plafond de montant : un chiffre d'affaires dépasse vite deux milliards.
const entierSaisi = (v: FormDataEntryValue | null) => {
  const n = parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10)
  return Number.isFinite(n) ? n : 0
}

// Je saisis les résultats d'un mois pour un budget. La base vérifie que le budget est à moi.
export async function saisirResultats(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const budget = String(formData.get('budget') ?? '')
  const client = String(formData.get('client') ?? '')
  const mois = String(formData.get('mois') ?? '')
  if (!estIdentifiant(budget) || !estIdentifiant(client)) return { erreur: 'Ce bon de commande est introuvable.', valeurs }
  if (!/^\d{4}-\d{2}-01$/.test(mois)) return { erreur: 'Choisis le mois.', valeurs }
  const chiffre = entierSaisi(formData.get('chiffre'))
  if (chiffre > 100_000_000_000_000) return { erreur: 'Ce chiffre d’affaires est trop grand.', valeurs }
  const { error } = await supabase.rpc('saisir_resultats', { p_budget: budget, p_mois: mois, p_rendez_vous: Math.min(entierSaisi(formData.get('rendez_vous')), 10_000_000), p_ventes: Math.min(entierSaisi(formData.get('ventes')), 10_000_000), p_chiffre: chiffre })
  if (error) return { erreur: 'Les résultats n’ont pas pu être enregistrés. Réessaie.', valeurs }
  revalidatePath('/', 'layout')
  redirect(`/clients/${client}/budgets/${budget}`)
}

// ---------- Une campagne déjà terminée, entrée à la main (maquette validée le 17/12/2026) ----------

// TikTok, Snapchat, Google… : Rubis ne les lit pas, et la campagne a tourné sans passer par lui. Elle entre « Terminée » dans le
// plan du budget, avec ses vraies dates et ses vrais chiffres : son budget est ce qu'elle a dépensé, son objectif vaut son résultat.
// Son ad set et son ad portent ses chiffres, comme après un import de résultats. Rien n'est annoncé au client.
export async function ajouterCampagnePassee(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const budget = await lireBudget(String(formData.get('budget_id') ?? ''))
  if (!budget || budget.etat !== 'ouvert') return { erreur: 'Ce budget n’est pas ouvert.', valeurs }
  const compte = (await listerComptesPub()).find((c) => c.id === formData.get('compte_id'))
  if (!compte) return { erreur: 'Choisis le compte pub.', valeurs, champ: 'compte_id' }
  if (compte.plateforme === 'Meta') return { erreur: 'Une campagne Meta se range depuis Media buying, avec « Attribuer ».', valeurs, champ: 'compte_id' }
  const objectif = trouverObjectif(String(formData.get('objectif') ?? ''))
  if (!objectif) return { erreur: 'Choisis l’objectif, le lieu de conversion et l’objectif de performance.', valeurs }
  const debut = date(formData.get('debut'))
  const fin = date(formData.get('fin'))
  const jour = aujourdhui()
  if (!debut) return { erreur: 'Saisis son premier jour.', valeurs, champ: 'debut' }
  if (!fin) return { erreur: 'Saisis son dernier jour.', valeurs, champ: 'fin' }
  if (fin < debut) return { erreur: 'Le dernier jour vient avant le premier.', valeurs, champ: 'fin' }
  if (fin > jour) return { erreur: 'Cette campagne n’est pas encore terminée : elle s’ajoute avec « Ajouter une campagne ».', valeurs, champ: 'fin' }
  const depense = lireCentimes(formData.get('depense'))
  if (depense <= 0) return { erreur: 'Saisis ce qu’elle a dépensé.', valeurs, champ: 'depense' }
  // Lu comme dans la fenêtre (« 2 427 399,00 » vaut 2 427 399), pour que le coût réel affiché soit celui qui s'enregistre.
  const resultat = lireMontant(formData.get('resultat'))
  const { depenseUsd, cout, objectif: vise } = calculPassee(depense, compte.taux_dollar, resultat, objectif.cpm)
  if (depenseUsd <= 0) return { erreur: 'Ce qu’elle a dépensé fait moins d’un centime de dollar.', valeurs, champ: 'depense' }
  const campagnes = await listerCampagnes(budget.id)
  const reste = resteARepartir(budget, campagnes)
  if (depenseUsd > cents(reste + margeDe(budget))) return { erreur: `Il reste ${usd(Math.max(reste, 0))} à répartir sur ce budget, et elle a dépensé ${usd(depenseUsd)}.`, valeurs, champ: 'depense' }

  const ordre = Math.max(0, ...campagnes.map((c) => c.ordre)) + 1
  const client = await lireClient(budget.client_id)
  const fiche = {
    budget_id: budget.id,
    ordre,
    // Son nom Rubis porte son premier jour, pas le jour où je l'entre.
    nom: nomCampagne(clientEtBudget(client?.nom ?? '', nomBudget(budget)), debut, compte.plateforme, objectif.nom, ordre),
    plateforme: compte.plateforme,
    objectif: objectif.nom,
    zone: texte(formData.get('zone'), 600),
    compte_id: compte.id,
    mode: 'cbo',
    budget_usd: depenseUsd,
    cout,
    cpm: objectif.cpm,
    objectif_calcule: vise,
    debut,
    fin,
    etat: 'terminee',
    lancee_le: debut,
    arretee_le: fin,
    passee: true,
    nom_plateforme: texte(formData.get('nom_plateforme'), 300),
  }
  // Le lieu de conversion s'écrit s'il est choisi. Tant que la base n'a pas sa colonne « lieu », la campagne s'enregistre sans.
  const lieu = texte(formData.get('lieu'), 80)
  let nee = await supabase.from('campagnes').insert({ ...fiche, lieu }).select('id').single()
  if (nee.error && /lieu/.test(nee.error.message)) nee = await supabase.from('campagnes').insert(fiche).select('id').single()
  if (nee.error || !nee.data) return { erreur: 'La campagne n’a pas pu être ajoutée. Réessaie.', valeurs }
  const campagneId = (nee.data as { id: string }).id
  // Ses chiffres : un ad set et un ad. Si l'un des deux manque, la campagne ne reste pas à moitié entrée.
  const adset = await supabase.from('adsets').insert({ campagne_id: campagneId, ordre: 1, ciblage: '', budget_usd: null, objectif_calcule: null }).select('id').single()
  const ad = adset.data
    ? await supabase.from('ads').insert({ adset_id: (adset.data as { id: string }).id, ordre: 1, lien_type: 'aucun', lien_url: '', drive_url: '', creatif: 'valide', resultat, depense, depense_usd: depenseUsd, resultats_au: fin })
    : null
  if (adset.error || !ad || ad.error) {
    await supabase.from('campagnes').delete().eq('id', campagneId)
    return { erreur: 'La campagne n’a pas pu être ajoutée en entier : rien n’a été gardé. Réessaie.', valeurs }
  }
  await noter(supabase, budget, [{ quoi: `Campagne déjà terminée, entrée à la main : ${etiquette({ objectif: fiche.objectif, ordre }, [...campagnes, { objectif: fiche.objectif }])} (${compte.plateforme})`, apres: usd(depenseUsd), prive: true }])
  revalidatePath('/', 'layout')
  redirect(pagePlan(budget))
}

// Retirer du plan une campagne entrée à la main : elle part avec son ad set et son ad, et ce qu'elle avait dépensé redevient
// à répartir. Une campagne lue chez Meta, ou lancée depuis Rubis, ne se retire pas.
export async function retirerCampagnePassee(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const campagne = await lireCampagne(String(formData.get('id') ?? ''))
  if (!campagne || !campagne.passee || campagne.meta_campagne_id) return
  const budget = await lireBudget(campagne.budget_id)
  if (!budget || budget.etat !== 'ouvert') return
  const { error } = await supabase.from('campagnes').delete().eq('id', campagne.id).eq('passee', true)
  if (!error) await noter(supabase, budget, [{ quoi: `Campagne entrée à la main, retirée : ${etiquette(campagne, await listerCampagnes(budget.id).then((l) => [...l, campagne]))}`, avant: usd(campagne.budget_usd), prive: true }])
  revalidatePath('/', 'layout')
  redirect(pagePlan(budget))
}
