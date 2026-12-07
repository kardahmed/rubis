'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { lireContexteEnvoi } from '@/lib/donnees-envoi'
import { jetonMeta, noterEchecMeta } from '@/lib/donnees-meta'
import { envoyerCampagne, preparerEnvoi } from '@/lib/meta-envoi'
import { adminClient } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'

const CATEGORIES = ['', 'HOUSING', 'EMPLOYMENT', 'CREDIT', 'ISSUES_ELECTIONS_POLITICS']
// Retour sur la page d'envoi, avec ce qui vient de se passer (et la réponse de Meta s'il y en a une).
function retour(id: string, etat: string, message = ''): never {
  const page = `/campagnes/envoyer/${id}`
  revalidatePath(page)
  redirect(`${page}?etat=${etat}${message ? `&message=${encodeURIComponent(message.slice(0, 300))}` : ''}`)
}

const montant = (v: FormDataEntryValue | null) => {
  const s = String(v ?? '').replace(/[\s  ]/g, '').replace(',', '.')
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : 0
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
  const prep = await preparerEnvoi(jeton, c)
  if (prep.bloquants.length) retour(id, 'bloque')

  const pageFb = String(formData.get('page') ?? '')
  if (prep.reglage?.page && !ctx.pages.some((p) => p.id === pageFb)) retour(id, 'page')
  const categorie = String(formData.get('categorie') ?? '')
  if (!CATEGORIES.includes(categorie)) retour(id, 'erreur')
  const budgetCampagne = montant(formData.get('budget_campagne'))
  const budgetsAdSets = Object.fromEntries(c.adsets.map((s) => [s.id, montant(formData.get(`budget_${s.id}`))]))
  if (c.mode === 'cbo' ? budgetCampagne <= 0 : Object.values(budgetsAdSets).some((b) => b <= 0)) retour(id, 'budget')

  // Un seul envoi, même si le bouton est cliqué deux fois : la campagne est marquée avant d'appeler Meta.
  const { data: pris } = await supabase.from('campagnes').update({ meta_envoyee_le: new Date().toISOString() }).eq('id', id).is('meta_envoyee_le', null).is('meta_campagne_id', null).select('id')
  if (!pris?.length) retour(id, 'deja')

  let r: Awaited<ReturnType<typeof envoyerCampagne>> | null = null
  try {
    r = await envoyerCampagne(jeton, c.nom, prep, { compte: compte.id, devise: compte.devise, page: pageFb, categorie, mode: c.mode, budgetCampagne, budgetsAdSets, debut: c.debut })
  } catch (e) {
    // Rien n'a été créé chez Meta : la campagne peut être renvoyée.
    await supabase.from('campagnes').update({ meta_envoyee_le: null }).eq('id', id)
    await noterEchecMeta(moi, 'envoi', e)
    retour(id, 'refus', e instanceof Error ? e.message : '')
  }
  if (!r) retour(id, 'erreur')

  // La campagne créée est reliée tout de suite, et ses ad sets créés aussi.
  await supabase.from('campagnes').update({ meta_campagne_id: r.campagne }).eq('id', id)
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
  retour(id, 'envoye')
}
