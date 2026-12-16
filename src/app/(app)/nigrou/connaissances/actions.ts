'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { texte } from '@/lib/format'
import { iaActive } from '@/lib/nigrou'
import { lireSourceIA, ouvrirLien } from '@/lib/nigrou-source'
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

// « Ajouter une source » : un lien ou un texte. Nigrou le lit et propose ce qu'il en garde, avec ce que la source ne dit pas.
// Rien n'est validé d'office : chaque proposition arrive « À valider ».
export async function ajouterSource(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = { lien: String(formData.get('lien') ?? '').slice(0, 600), texte: String(formData.get('texte') ?? '').slice(0, 60_000) }
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis recommence.', valeurs }
  if (!iaActive()) return { erreur: 'Il manque la clé de l’IA (ANTHROPIC_API_KEY) dans les variables de l’hébergement : Nigrou ne peut pas lire la source.', valeurs }
  const adresse = valeurs.lien.trim()
  const colle = texte(valeurs.texte, 60_000)
  if (!adresse && colle.length < 200) return { erreur: 'Donne un lien, ou colle le texte de la source (au moins quelques phrases).', valeurs }
  if (adresse && !lien(adresse)) return { erreur: 'Le lien doit commencer par https://', valeurs }
  // Le texte collé passe devant le lien : c'est lui qu'Ahmad a sous les yeux. Le lien reste la source affichée.
  let source = { texte: colle, titre: '', url: adresse ? lien(adresse) : '' }
  if (colle.length < 200) {
    const page = await ouvrirLien(adresse)
    if (!page.ok) return { erreur: page.erreur, valeurs }
    source = { texte: page.texte, titre: page.titre, url: lien(adresse) }
  }
  const lu = await lireSourceIA(source)
  if (!lu.ok) return { erreur: lu.erreur, valeurs }
  if (lu.propositions.length === 0) return { erreur: 'Nigrou n’a rien trouvé à retenir dans cette source pour tes campagnes.', valeurs }
  const { data, error } = await supabase
    .from('nigrou_connaissances')
    .insert(lu.propositions.map((k, i) => ({ ...k, source_url: source.url, etat: 'valider', origine: 'source', rang: i })))
    .select('id,rang')
  if (error || !data?.length) return { erreur: 'Les propositions de Nigrou n’ont pas pu être enregistrées. Réessaie.', valeurs }
  const premiere = (data as { id: string; rang: number }[]).sort((a, b) => a.rang - b.rang)[0].id
  revalidatePath('/nigrou/connaissances')
  redirect(`/nigrou/connaissances?etat=valider&k=${premiere}`)
}
