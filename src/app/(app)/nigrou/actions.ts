'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { listerToutesCampagnes } from '@/lib/donnees'
import { listerCampagnesMeta } from '@/lib/donnees-campagnes-meta'
import { jetonMeta } from '@/lib/donnees-meta'
import { objectifMeta, resultatMeta } from '@/lib/meta-libelles'
import {
  ACTIONS,
  GENRES_REGLE,
  comprendre,
  declenchements,
  diffusionLue,
  droitsDe,
  executer,
  joursRecents,
  lireEntites,
  nomAction,
  repondre,
  trouverCible,
  type CarteOrdre,
  type CleAction,
  type Entite,
  type Regle,
} from '@/lib/nigrou'
import { utilisateur } from '@/lib/supabase/server'

export type Message = { id: string; qui: 'moi' | 'nigrou'; texte: string; carte: CarteOrdre | { type: 'reponse'; sources: string[] } | { type: 'refus'; proposer?: CleAction; cible?: Entite } | null; cree_le: string }

async function session() {
  const { supabase, id } = await utilisateur()
  if (!id) redirect('/connexion')
  return { supabase, moi: id }
}

export async function historiqueNigrou(): Promise<Message[]> {
  const { supabase } = await session()
  const { data } = await supabase.from('nigrou_messages').select('id,qui,texte,carte,cree_le').order('cree_le', { ascending: false }).limit(40)
  return ((data ?? []) as Message[]).reverse()
}

async function dire(supabase: Awaited<ReturnType<typeof session>>['supabase'], texte: string, carte: Message['carte'] = null, page = '') {
  await supabase.from('nigrou_messages').insert({ qui: 'nigrou', texte, carte, page })
}
async function noter(supabase: Awaited<ReturnType<typeof session>>['supabase'], j: { origine?: 'ordre' | 'regle'; demande: string; cible?: string; avant?: string; apres?: string; resultat: string; detail?: string }) {
  await supabase.from('nigrou_journal').insert({ origine: j.origine ?? 'ordre', demande: j.demande.slice(0, 500), cible: j.cible ?? '', avant: j.avant ?? '', apres: j.apres ?? '', resultat: j.resultat, detail: (j.detail ?? '').slice(0, 500) })
}

// Les chiffres que Nigrou peut citer : les campagnes lues chez Meta (les plus dépensières), et le plan de Rubis.
async function contexte(): Promise<string> {
  const [metas, plans] = await Promise.all([listerCampagnesMeta(), listerToutesCampagnes()])
  const lignes = metas.slice(0, 40).map((m) => {
    const t = m.totaux
    const d = t ? (m.compte.devise === 'USD' ? t.depense : t.dollars) : 0
    const res = t?.resultats ?? null
    return `- « ${m.nom} » (compte ${m.compte.nom || m.compte.id}, ${m.compte.devise}) : ${objectifMeta(m.objectif)}, ${diffusionLue(m.etat)}${m.diffuse ? ', diffuse' : ''} ; dépensé ${t ? `${t.depense.toFixed(2)} ${m.compte.devise}${d != null ? ` (${d.toFixed(2)} $)` : ''}` : '0'} ; ${res != null ? `${res} ${resultatMeta(t?.resultat_type ?? '')}${d && res ? `, ${(d / res).toFixed(2)} $ par résultat` : ''}` : 'aucun résultat compté'} ; impressions ${t?.impressions ?? 0} ; ${m.plan ? `bon de commande ${m.plan.budget_nom} de ${m.plan.client_nom}` : 'sans bon de commande'}.`
  })
  const plan = plans.slice(0, 30).map((p) => `- Plan « ${p.nom} » : ${p.client_nom}, budget ${p.budget_usd} $, objectif calculé ${p.objectif_calcule}, état ${p.etat}.`)
  return `Campagnes chez Meta (depuis leur début) :\n${lignes.join('\n')}\n\nCampagnes du plan de Rubis :\n${plan.join('\n')}`
}

// Un message à Nigrou, depuis le widget ou sa page : une question, ou un ordre sur Meta.
export async function parlerANigrou(texte: string, page: string): Promise<Message[]> {
  const { supabase, moi } = await session()
  const t = texte.trim().slice(0, 1000)
  if (!t) return historiqueNigrou()
  await supabase.from('nigrou_messages').insert({ qui: 'moi', texte: t, page: page.slice(0, 120) })
  const { data: reglages } = await supabase.from('nigrou_reglages').select('droits').maybeSingle()
  const droits = droitsDe(reglages?.droits)
  const intention = await comprendre(t)

  if (intention.genre === 'question') {
    if (droits.lire === 'bloque') await dire(supabase, 'Lire tes campagnes est bloqué dans mes droits : je ne peux pas répondre.', { type: 'refus', proposer: 'lire' })
    else {
      const r = await repondre(t, await contexte())
      await dire(supabase, r.texte, { type: 'reponse', sources: r.sources })
    }
    return historiqueNigrou()
  }
  // Ta règle, quoi qu'il arrive : jamais de date de fin ni de limite de diffusion.
  if (intention.genre === 'datefin') {
    await dire(supabase, 'Non : pas de date de fin ni de limite de diffusion, c’est ta règle. Le jour où tu veux l’arrêter, dis-moi « pause ».', { type: 'refus' })
    await noter(supabase, { demande: t, resultat: 'refuse_regle', detail: 'Date de fin ou limite de diffusion' })
    return historiqueNigrou()
  }
  const action: CleAction = intention.genre === 'supprimer' ? 'supprimer' : intention.genre
  const entites = await lireEntites(supabase)
  const cible = trouverCible(intention.cible, entites)
  if (droits[action] === 'bloque') {
    await dire(supabase, `Je ne peux pas : « ${nomAction(action)} » est bloqué dans mes droits.${cible && action === 'supprimer' ? ' Je peux la mettre en pause.' : ''}`, { type: 'refus', proposer: action === 'supprimer' && cible ? 'pause' : undefined, cible: cible ?? undefined })
    await noter(supabase, { demande: t, cible: cible?.nom, resultat: 'refuse_droits', detail: nomAction(action) })
    return historiqueNigrou()
  }
  if (!cible) {
    await dire(supabase, 'Je ne trouve pas cette campagne, cet ad set ou cette pub chez Meta. Écris son nom comme dans le gestionnaire de pubs (une partie suffit).')
    return historiqueNigrou()
  }
  return preparerOrdre(action, cible, t, intention.montant, intention.nom, moi)
}

// La fiche « Ce qui va changer » : exécutée tout de suite si le droit est « Toujours », sinon elle attend ton oui.
async function preparerOrdre(action: CleAction, cible: Entite, demande: string, montant: number | undefined, nom: string | undefined, moi: string): Promise<Message[]> {
  const { supabase } = await session()
  const { data: reglages } = await supabase.from('nigrou_reglages').select('droits').maybeSingle()
  const droits = droitsDe(reglages?.droits)
  const { data: compte } = await supabase.from('meta_comptes').select('devise').eq('id', cible.compte).maybeSingle()
  const devise = (compte?.devise as string) ?? 'USD'
  const carte: CarteOrdre = { type: 'ordre', action, cible, avant: diffusionLue(cible.statut), apres: diffusionLue(cible.statut), etat: 'attente' }
  if (action === 'pause') carte.apres = 'En pause'
  else if (action === 'relancer') carte.apres = 'Active'
  else if (action === 'budget') {
    if (!montant || montant <= 0) {
      await dire(supabase, 'Dis-moi le nouveau budget par jour, avec le montant : « budget de … à 20 ».')
      return historiqueNigrou()
    }
    if (cible.niveau === 'ad' || cible.budget_jour == null) {
      await dire(supabase, `Le budget de « ${cible.nom} » n’est pas réglé à ce niveau : donne-moi ${cible.niveau === 'campagne' ? 'l’ad set (budget par ad set)' : 'la campagne (budget de campagne)'}.`)
      return historiqueNigrou()
    }
    carte.budget = { avant: cible.budget_jour / 100, apres: montant, devise }
    carte.avant = `${(cible.budget_jour / 100).toFixed(2)} ${devise} par jour`
    carte.apres = `${montant.toFixed(2)} ${devise} par jour`
  } else if (action === 'renommer') {
    if (!nom) {
      await dire(supabase, 'Dis-moi le nouveau nom : « renomme … en … ».')
      return historiqueNigrou()
    }
    carte.nom = nom.slice(0, 300)
    carte.avant = cible.nom
    carte.apres = carte.nom
  } else {
    await dire(supabase, `« ${nomAction(action)} » ne se fait pas encore depuis Nigrou : fais-le dans Meta ou dans Rubis.`)
    return historiqueNigrou()
  }
  if (droits[action] === 'toujours') {
    const { data } = await supabase.from('nigrou_messages').insert({ qui: 'nigrou', texte: 'Je le fais.', carte }).select('id').single()
    if (data) await faire(data.id as string, demande, moi)
    return historiqueNigrou()
  }
  await supabase.from('nigrou_messages').insert({ qui: 'nigrou', texte: `Je l’ai trouvée. Voilà ce que je vais faire sur Meta :`, carte: { ...carte, message: demande } })
  return historiqueNigrou()
}

async function faire(messageId: string, demande: string, moi: string) {
  const { supabase } = await session()
  const { data: m } = await supabase.from('nigrou_messages').select('carte').eq('id', messageId).maybeSingle()
  const carte = m?.carte as CarteOrdre | undefined
  if (!carte || carte.type !== 'ordre' || carte.etat !== 'attente') return
  const { data: reglages } = await supabase.from('nigrou_reglages').select('droits').maybeSingle()
  if (droitsDe(reglages?.droits)[carte.action] === 'bloque') {
    await supabase.from('nigrou_messages').update({ carte: { ...carte, etat: 'annule', message: 'Bloqué dans mes droits.' } }).eq('id', messageId)
    return
  }
  const jeton = await jetonMeta(moi)
  if (!jeton) {
    await supabase.from('nigrou_messages').update({ carte: { ...carte, etat: 'erreur', message: 'Meta n’est plus connecté : reconnecte-le dans Mes informations, Meta.' } }).eq('id', messageId)
    return
  }
  const { data: compte } = await supabase.from('meta_comptes').select('devise').eq('id', carte.cible.compte).maybeSingle()
  const r = await executer(jeton, carte, (compte?.devise as string) ?? 'USD')
  await supabase.from('nigrou_messages').update({ carte: { ...carte, etat: r.ok ? 'fait' : 'erreur', apres: r.ok ? r.apres : carte.apres, message: r.message } }).eq('id', messageId)
  await noter(supabase, { demande: carte.message || demande, cible: carte.cible.nom, avant: carte.avant, apres: r.ok ? r.apres : carte.avant, resultat: r.ok ? 'fait' : 'erreur', detail: r.message })
  // La campagne du plan suit ce que Meta fait (pause ou reprise d'une campagne reliée).
  if (r.ok && carte.cible.niveau === 'campagne' && (carte.action === 'pause' || carte.action === 'relancer'))
    await supabase
      .from('campagnes')
      .update({ etat: carte.action === 'pause' ? 'pause' : 'encours' })
      .eq('meta_campagne_id', carte.cible.id)
      .in('etat', carte.action === 'pause' ? ['encours'] : ['pause'])
  await dire(supabase, r.ok ? `C’est fait. « ${carte.cible.nom} » : ${r.apres}. ${r.message}` : `Meta a refusé : ${r.message} Rien n’a changé.`)
  revalidatePath('/media-buying')
  revalidatePath('/media-planning')
}

export async function confirmerOrdre(messageId: string): Promise<Message[]> {
  const { moi } = await session()
  await faire(messageId, '', moi)
  return historiqueNigrou()
}

export async function annulerOrdre(messageId: string): Promise<Message[]> {
  const { supabase } = await session()
  const { data: m } = await supabase.from('nigrou_messages').select('carte').eq('id', messageId).maybeSingle()
  const carte = m?.carte as CarteOrdre | undefined
  if (carte?.type === 'ordre' && carte.etat === 'attente') {
    await supabase.from('nigrou_messages').update({ carte: { ...carte, etat: 'annule' } }).eq('id', messageId)
    await dire(supabase, 'Annulé : rien n’a bougé sur Meta.')
  }
  return historiqueNigrou()
}

// « Mettre en pause » proposé après un refus (supprimer bloqué).
export async function proposerPause(cible: Entite): Promise<Message[]> {
  const { moi } = await session()
  return preparerOrdre('pause', cible, `Mettre « ${cible.nom} » en pause`, undefined, undefined, moi)
}

export async function effacerConversation(): Promise<Message[]> {
  const { supabase } = await session()
  await supabase.from('nigrou_messages').delete().not('id', 'is', null)
  return []
}

// ---------- Page de Nigrou : réglages, droits, règles ----------

export async function enregistrerDroits(formData: FormData) {
  const { supabase, moi } = await session()
  const droits = Object.fromEntries(ACTIONS.map((a) => [a.cle, String(formData.get(`droit_${a.cle}`) ?? a.defaut)]))
  await supabase.from('nigrou_reglages').upsert({ user_id: moi, droits: droitsDe(droits), modifie_le: new Date().toISOString() }, { onConflict: 'user_id' })
  revalidatePath('/nigrou')
  redirect('/nigrou?ok=droits#droits')
}

export async function enregistrerReglagesNigrou(formData: FormData) {
  const { supabase, moi } = await session()
  const heure = Math.min(23, Math.max(0, Math.round(Number(formData.get('heure_point') ?? 7)) || 7))
  await supabase.from('nigrou_reglages').upsert({ user_id: moi, heure_point: heure, par_email: formData.get('par_email') === 'on', modifie_le: new Date().toISOString() }, { onConflict: 'user_id' })
  revalidatePath('/nigrou')
  redirect('/nigrou?ok=reglages#reglages')
}

const lireRegle = (formData: FormData) => {
  const genre = GENRES_REGLE.find((g) => g.cle === formData.get('genre'))?.cle
  const seuil = Number(String(formData.get('seuil') ?? '').replace(',', '.'))
  const jours = Math.min(30, Math.max(1, Math.round(Number(formData.get('jours') ?? 1)) || 1))
  const alors = formData.get('alors') === 'prevenir' ? 'prevenir' : 'pause'
  return genre && seuil > 0 ? { genre, seuil, jours: genre === 'depense_jour' ? 1 : jours, alors: alors as Regle['alors'] } : null
}

// L'essai d'une règle sur les 30 derniers jours : combien de fois elle se serait déclenchée.
export async function essayerRegle(formData: FormData) {
  const r = lireRegle(formData)
  if (!r) redirect('/nigrou?regle=invalide#regles')
  const p = new URLSearchParams({ essai: '1', genre: r.genre, seuil: String(r.seuil), jours: String(r.jours), alors: r.alors })
  redirect(`/nigrou?${p.toString()}#regles`)
}

export async function creerRegle(formData: FormData) {
  const { supabase, moi } = await session()
  const r = lireRegle(formData)
  if (!r) redirect('/nigrou?regle=invalide#regles')
  const nom = String(formData.get('nom') ?? '').trim().slice(0, 80) || GENRES_REGLE.find((g) => g.cle === r.genre)!.nom
  await supabase.from('nigrou_regles').insert({ user_id: moi, nom, ...r, active: true })
  revalidatePath('/nigrou')
  redirect('/nigrou?ok=regle#regles')
}

export async function basculerRegle(formData: FormData) {
  const { supabase } = await session()
  const id = String(formData.get('id') ?? '')
  const { data } = await supabase.from('nigrou_regles').select('active').eq('id', id).maybeSingle()
  if (data) await supabase.from('nigrou_regles').update({ active: !data.active }).eq('id', id)
  revalidatePath('/nigrou')
  redirect('/nigrou#regles')
}

export async function supprimerRegle(formData: FormData) {
  const { supabase } = await session()
  await supabase.from('nigrou_regles').delete().eq('id', String(formData.get('id') ?? ''))
  revalidatePath('/nigrou')
  redirect('/nigrou#regles')
}

// Pour la page : ce que la règle essayée aurait fait sur le passé.
export async function essaiSurPasse(r: Pick<Regle, 'genre' | 'seuil' | 'jours'>) {
  const { supabase } = await session()
  const [jours, plans, metas] = await Promise.all([joursRecents(supabase, 30), listerToutesCampagnes(), supabase.from('meta_campagnes').select('id,nom')])
  const budgets = new Map(plans.filter((p) => p.meta_campagne_id).map((p) => [p.meta_campagne_id as string, p.budget_usd]))
  const noms = new Map(((metas.data ?? []) as { id: string; nom: string }[]).map((m) => [m.id, m.nom]))
  return declenchements(r, jours, budgets).map((d) => ({ ...d, nom: noms.get(d.campagne) ?? d.campagne }))
}
