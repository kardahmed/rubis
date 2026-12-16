'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const lien = (v: FormDataEntryValue | null) => {
  const t = String(v ?? '').trim().slice(0, 600)
  return /^https:\/\/[^\s"'<>]+$/.test(t) ? t : ''
}

// Valider, refuser, ou remettre « À valider » : Nigrou ne se sert que de ce qui est validé.
export async function deciderConnaissance(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) redirect('/connexion')
  const id = String(formData.get('id') ?? '')
  const vers = String(formData.get('vers') ?? '')
  const suite = /^[a-z]{0,10}$/.test(String(formData.get('etat') ?? '')) ? String(formData.get('etat') ?? '') : ''
  if (UUID.test(id) && ['validee', 'refusee', 'valider'].includes(vers)) await supabase.from('nigrou_connaissances').update({ etat: vers, decidee_le: vers === 'valider' ? null : new Date().toISOString() }).eq('id', id)
  revalidatePath('/nigrou/connaissances')
  redirect(`/nigrou/connaissances?${suite ? `etat=${suite}&` : ''}k=${UUID.test(id) ? id : ''}`)
}

// Corriger une connaissance : ses phrases, sa preuve, sa source. Une connaissance corrigée reste dans son état.
export async function corrigerConnaissance(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = Object.fromEntries([...formData.entries()].flatMap(([k, v]) => (typeof v === 'string' && !k.startsWith('$') ? [[k, v]] : [])))
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis enregistre de nouveau.', valeurs }
  const id = String(formData.get('id') ?? '')
  if (!UUID.test(id)) return { erreur: 'Cette connaissance est introuvable.', valeurs }
  const preuve = (['officiel', 'observe', 'toi'] as const).find((p) => p === formData.get('preuve'))
  const fiche = {
    titre: texte(formData.get('titre'), 160),
    phrase: texte(formData.get('phrase'), 500),
    ...(preuve ? { preuve } : {}),
    source_nom: texte(formData.get('source_nom'), 200),
    source_date: texte(formData.get('source_date'), 60),
    source_url: lien(formData.get('source_url')),
    dit: texte(formData.get('dit'), 2000),
    change: texte(formData.get('change'), 2000),
    ne_dit_pas: texte(formData.get('ne_dit_pas'), 2000),
    contre_nom: texte(formData.get('contre_nom'), 200),
    contre_url: lien(formData.get('contre_url')),
    usage: texte(formData.get('usage'), 2000),
  }
  if (!fiche.titre || !fiche.phrase) return { erreur: 'Il faut un titre et la phrase « Ce que Nigrou sait ».', valeurs }
  if (String(formData.get('source_url') ?? '').trim() && !fiche.source_url) return { erreur: 'Le lien de la source doit commencer par https://', valeurs }
  if (String(formData.get('contre_url') ?? '').trim() && !fiche.contre_url) return { erreur: 'Le lien de la deuxième source doit commencer par https://', valeurs }
  const { error } = await supabase.from('nigrou_connaissances').update(fiche).eq('id', id)
  if (error) return { erreur: 'La connaissance n’a pas pu être enregistrée. Réessaie.', valeurs }
  revalidatePath('/nigrou/connaissances')
  redirect(`/nigrou/connaissances?k=${id}`)
}
