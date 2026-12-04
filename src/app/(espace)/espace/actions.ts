'use server'

import { revalidatePath } from 'next/cache'
import { PLATEFORMES } from '@/lib/ads'
import { utilisateur } from '@/lib/supabase/server'

// Actions de l'espace d'un client. Chacune passe par une fonction « espace_… » de la base,
// qui retrouve le client d'après le compte connecté : rien ne vient du formulaire pour dire qui il est.

// Le client dit « C'est fait » pour le partage des accès d'une plateforme.
export async function accesFait(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const plateforme = PLATEFORMES.find((p) => p === formData.get('plateforme'))
  if (!moi || !plateforme) return
  await supabase.rpc('espace_acces_fait', { p_plateforme: plateforme })
  revalidatePath('/espace', 'layout')
}
