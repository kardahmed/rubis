'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { utilisateur } from '@/lib/supabase/server'

const estMeta = (v: string) => /^\d{1,32}$/.test(v)
const page = (meta: string) => `/campagnes/meta/${meta}`

// Retour sur la campagne de Meta, avec ce qui vient de se passer.
function retour(meta: string, etat: string): never {
  revalidatePath(page(meta))
  revalidatePath('/campagnes')
  redirect(`${page(meta)}?etat=${etat}`)
}

async function connecte() {
  const { supabase, id } = await utilisateur()
  if (!id) redirect('/connexion')
  return supabase
}

// Relier une campagne de Meta à une campagne d'un bon de commande. Une campagne de Meta n'a qu'une campagne du plan.
export async function relierCampagneMeta(formData: FormData) {
  const supabase = await connecte()
  const meta = String(formData.get('meta') ?? '')
  const plan = String(formData.get('campagne') ?? '')
  if (!estMeta(meta)) redirect('/campagnes')
  if (!estIdentifiant(plan)) retour(meta, 'choisir')
  const { data: lue } = await supabase.from('meta_campagnes').select('id').eq('id', meta).maybeSingle()
  if (!lue) redirect('/campagnes')
  // L'ancien lien de cette campagne de Meta tombe d'abord : elle n'en garde qu'un.
  const { error: ancien } = await supabase.from('campagnes').update({ meta_campagne_id: null }).eq('meta_campagne_id', meta)
  if (ancien) retour(meta, 'erreur')
  const { data, error } = await supabase.from('campagnes').update({ meta_campagne_id: meta }).eq('id', plan).is('meta_campagne_id', null).select('id')
  if (error || !data?.length) retour(meta, 'erreur')
  retour(meta, 'relie')
}

export async function delierCampagneMeta(formData: FormData) {
  const supabase = await connecte()
  const meta = String(formData.get('meta') ?? '')
  if (!estMeta(meta)) redirect('/campagnes')
  const { error } = await supabase.from('campagnes').update({ meta_campagne_id: null }).eq('meta_campagne_id', meta)
  if (error) retour(meta, 'erreur')
  retour(meta, 'delie')
}
