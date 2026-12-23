'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { utilisateur } from '@/lib/supabase/server'
import { synchroniserCampagnesTiktok } from '@/lib/tiktok-liaison'

// « Relier les N campagnes » (maquette validée le 21/12/2026) : chaque campagne cochée, ou choisie dans un menu « Choisir »,
// se relie à sa campagne chez TikTok. Ses chiffres viennent ensuite de TikTok à chaque lecture.
export async function relierCampagnesTiktok(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const paires = new Map<string, string>()
  for (const v of formData.getAll('lier')) {
    const [campagne, tiktok] = String(v).split(':')
    if (estIdentifiant(campagne) && /^\d{1,32}$/.test(tiktok ?? '')) paires.set(campagne, tiktok)
  }
  for (const [cle, v] of formData.entries()) {
    if (!cle.startsWith('choix:')) continue
    const campagne = cle.slice(6)
    const tiktok = String(v)
    if (estIdentifiant(campagne) && /^\d{1,32}$/.test(tiktok)) paires.set(campagne, tiktok)
  }
  if (!paires.size) redirect('/mes-informations/tiktok/relier?etat=rien')
  // Une campagne de TikTok ne se relie qu'une fois : la même choisie deux fois, seule la première compte.
  const vues = new Set<string>()
  const [{ data: connues }, { data: prises }, { data: aLier }] = await Promise.all([
    supabase.from('tiktok_campagnes').select('id').in('id', [...new Set(paires.values())]),
    supabase.from('campagnes').select('tiktok_campagne_id').not('tiktok_campagne_id', 'is', null),
    supabase.from('campagnes').select('id').eq('plateforme', 'TikTok').is('tiktok_campagne_id', null).in('id', [...paires.keys()]),
  ])
  const existent = new Set(((connues ?? []) as { id: string }[]).map((x) => x.id))
  const dejaPrises = new Set(((prises ?? []) as { tiktok_campagne_id: string }[]).map((x) => x.tiktok_campagne_id))
  const libres = new Set(((aLier ?? []) as { id: string }[]).map((x) => x.id))
  const relies: string[] = []
  for (const [campagne, tiktok] of paires) {
    if (!libres.has(campagne) || !existent.has(tiktok) || dejaPrises.has(tiktok) || vues.has(tiktok)) continue
    vues.add(tiktok)
    const { error } = await supabase.from('campagnes').update({ tiktok_campagne_id: tiktok }).eq('id', campagne).is('tiktok_campagne_id', null)
    if (!error) relies.push(campagne)
  }
  // Leurs chiffres arrivent tout de suite, depuis les totaux déjà lus chez TikTok.
  if (relies.length) await synchroniserCampagnesTiktok(supabase, moi, relies).catch(() => null)
  revalidatePath('/mes-informations/tiktok')
  revalidatePath('/', 'layout')
  redirect(`/mes-informations/tiktok?etat=${relies.length ? `relies-${relies.length}` : 'erreur'}`)
}
