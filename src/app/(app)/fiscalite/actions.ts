'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { aujourdhui } from '@/lib/calculs'
import { estDemarche } from '@/lib/fiscal'
import { utilisateur } from '@/lib/supabase/server'

// Coche ou décoche une démarche de l'exercice : déclaration déposée, cotisation payée.
export async function marquerDemarche(formData: FormData) {
  const exercice = Number(formData.get('exercice'))
  const type = String(formData.get('type') ?? '')
  const faite = formData.get('faite') === '1'
  const tout = formData.get('tout') === '1' ? '&tout=1' : ''
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  if (!Number.isInteger(exercice) || exercice < 2020 || exercice > 2100 || !estDemarche(type)) redirect('/fiscalite')

  const { error } = faite
    ? await supabase
        .from('declarations')
        .upsert({ user_id: moi, exercice, type, fait_le: aujourdhui() }, { onConflict: 'user_id,exercice,type' })
    : await supabase.from('declarations').delete().eq('exercice', exercice).eq('type', type)

  revalidatePath('/fiscalite')
  redirect(`/fiscalite?exercice=${exercice}${tout}${error ? '&erreur=1' : ''}`)
}
