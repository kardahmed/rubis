'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { utilisateur } from '@/lib/supabase/server'
import { synchroniserCampagnesTiktok } from '@/lib/tiktok-liaison'

// Relier ou délier une campagne de TikTok depuis sa page, comme une campagne de Meta.

const estTiktok = (v: string) => /^\d{1,32}$/.test(v)
const page = (tiktok: string) => `/campagnes/tiktok/${tiktok}`

// Retour sur la campagne de TikTok, avec ce qui vient de se passer. Le plan et ses chiffres changent aussi.
function retour(tiktok: string, etat: string): never {
  revalidatePath(page(tiktok))
  revalidatePath('/', 'layout')
  redirect(`${page(tiktok)}?etat=${etat}`)
}

async function connecte() {
  const { supabase, id } = await utilisateur()
  if (!id) redirect('/connexion')
  return { supabase, moi: id }
}

// Relier une campagne de TikTok à une campagne TikTok d'un bon de commande. Une campagne de TikTok n'a qu'une campagne du plan.
export async function relierCampagneTiktok(formData: FormData) {
  const { supabase, moi } = await connecte()
  const tiktok = String(formData.get('tiktok') ?? '')
  const plan = String(formData.get('campagne') ?? '')
  if (!estTiktok(tiktok)) redirect('/campagnes')
  if (!estIdentifiant(plan)) retour(tiktok, 'choisir')
  const { data: lue } = await supabase.from('tiktok_campagnes').select('id').eq('id', tiktok).maybeSingle()
  if (!lue) redirect('/campagnes')
  // L'ancien lien de cette campagne de TikTok tombe d'abord : elle n'en garde qu'un.
  const { error: ancien } = await supabase.from('campagnes').update({ tiktok_campagne_id: null }).eq('tiktok_campagne_id', tiktok)
  if (ancien) retour(tiktok, 'erreur')
  const { data, error } = await supabase.from('campagnes').update({ tiktok_campagne_id: tiktok }).eq('id', plan).eq('plateforme', 'TikTok').is('tiktok_campagne_id', null).select('id')
  if (error || !data?.length) retour(tiktok, 'erreur')
  // Ses chiffres arrivent tout de suite, depuis les totaux déjà lus chez TikTok.
  await synchroniserCampagnesTiktok(moi, [plan]).catch(() => null)
  retour(tiktok, 'relie')
}

export async function delierCampagneTiktok(formData: FormData) {
  const { supabase } = await connecte()
  const tiktok = String(formData.get('tiktok') ?? '')
  if (!estTiktok(tiktok)) redirect('/campagnes')
  const { error } = await supabase.from('campagnes').update({ tiktok_campagne_id: null }).eq('tiktok_campagne_id', tiktok)
  if (error) retour(tiktok, 'erreur')
  retour(tiktok, 'delie')
}
