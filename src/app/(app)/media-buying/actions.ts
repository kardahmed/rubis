'use server'

import { revalidatePath } from 'next/cache'
import { COLONNES, PREREGLAGES, colonnesValables, formuleComplete, lireFormule, type FormatIndicateur, type Indicateur } from '@/lib/colonnes'
import { jetonMeta } from '@/lib/donnees-meta'
import { apercuPubMeta, phraseErreurMeta } from '@/lib/meta-api'
import { metaPret } from '@/lib/meta-cle'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'

export type ApercuPub = { src: string; largeur: number; hauteur: number } | { probleme: string }

// Le créatif d'une pub « en grand » : l'aperçu que Meta donne de la pub, telle qu'elle passe dans le fil d'un téléphone.
// Rien n'est gardé : l'adresse de l'aperçu ne vaut que quelques heures, elle est redemandée à chaque ouverture.
export async function apercuPub(ad: string): Promise<ApercuPub> {
  if (!/^\d{1,32}$/.test(ad)) return { probleme: 'Pub inconnue.' }
  const { supabase, id } = await utilisateur()
  if (!id) return { probleme: 'Reconnecte-toi à Rubis.' }
  // La pub est bien une des miennes : la base ne montre que mes lignes.
  const { data } = await supabase.from('meta_ads').select('id').eq('id', ad).maybeSingle()
  if (!data) return { probleme: 'Pub inconnue.' }
  if (!metaPret() || !adminPret()) return { probleme: 'Meta n’est pas relié à Rubis.' }
  const jeton = await jetonMeta(id)
  if (!jeton) return { probleme: 'Meta a fermé la connexion. Reconnecte Meta dans Mes informations.' }
  try {
    return (await apercuPubMeta(jeton, ad)) ?? { probleme: 'Meta ne donne pas d’aperçu pour cette pub.' }
  } catch (e) {
    return { probleme: phraseErreurMeta(e) }
  }
}

// ---------- Colonnes (ligne 2, maquettes validées le 15/12/2026) ----------

type Fait = { ok: true } | { probleme: string }
const REFUS = 'Rubis n’a pas pu enregistrer. Réessaie.'

async function moi() {
  const { supabase, id } = await utilisateur()
  return id ? { supabase, id } : null
}
async function mesIndicateurs(supabase: Awaited<ReturnType<typeof utilisateur>>['supabase']): Promise<Indicateur[]> {
  const { data } = await supabase.from('buying_indicateurs').select('id,nom,formule,format,description')
  return ((data ?? []) as { id: string; nom: string; formule: unknown; format: FormatIndicateur; description: string }[]).flatMap((x) => {
    const formule = lireFormule(x.formule)
    return formule ? [{ ...x, formule }] : []
  })
}

// Le préréglage affiché : un de Rubis (« performance »…) ou un des miens (« p:<id> »). Il reste en place à la prochaine visite.
export async function choisirPrereglage(prereglage: string): Promise<Fait> {
  const m = await moi()
  if (!m) return { probleme: 'Reconnecte-toi à Rubis.' }
  const connu = PREREGLAGES.some((p) => p.cle === prereglage)
  if (!connu) {
    if (!/^p:[0-9a-f-]{36}$/.test(prereglage)) return { probleme: 'Préréglage inconnu.' }
    const { data } = await m.supabase.from('buying_prereglages').select('id').eq('id', prereglage.slice(2)).maybeSingle()
    if (!data) return { probleme: 'Préréglage inconnu.' }
  }
  const { error } = await m.supabase.from('buying_reglages').upsert({ user_id: m.id, prereglage, modifie_le: new Date().toISOString() }, { onConflict: 'user_id' })
  if (error) return { probleme: REFUS }
  revalidatePath('/media-buying')
  return { ok: true }
}

// « Appliquer » : les colonnes cochées, dans l'ordre choisi, sans en faire un préréglage.
export async function appliquerColonnes(colonnes: string[]): Promise<Fait> {
  const m = await moi()
  if (!m) return { probleme: 'Reconnecte-toi à Rubis.' }
  const cles = colonnesValables(colonnes, await mesIndicateurs(m.supabase))
  if (cles.length === 0) return { probleme: 'Coche au moins une colonne.' }
  const { error } = await m.supabase.from('buying_reglages').upsert({ user_id: m.id, prereglage: 'libre', colonnes: cles, modifie_le: new Date().toISOString() }, { onConflict: 'user_id' })
  if (error) return { probleme: REFUS }
  revalidatePath('/media-buying')
  return { ok: true }
}

// « Enregistrer comme préréglage » : il s'ajoute à « Mes préréglages » et devient celui qui est affiché. Le même nom le remplace.
export async function enregistrerPrereglage(nom: string, colonnes: string[]): Promise<Fait> {
  const m = await moi()
  if (!m) return { probleme: 'Reconnecte-toi à Rubis.' }
  const propre = String(nom ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
  if (!propre) return { probleme: 'Donne un nom au préréglage.' }
  if (PREREGLAGES.some((p) => p.nom.toLowerCase() === propre.toLowerCase())) return { probleme: 'Ce nom est celui d’un préréglage de Rubis : choisis-en un autre.' }
  const cles = colonnesValables(colonnes, await mesIndicateurs(m.supabase))
  if (cles.length === 0) return { probleme: 'Coche au moins une colonne.' }
  const { data, error } = await m.supabase.from('buying_prereglages').upsert({ user_id: m.id, nom: propre, colonnes: cles }, { onConflict: 'user_id,nom' }).select('id').single()
  if (error || !data) return { probleme: REFUS }
  const { error: e2 } = await m.supabase.from('buying_reglages').upsert({ user_id: m.id, prereglage: `p:${(data as { id: string }).id}`, modifie_le: new Date().toISOString() }, { onConflict: 'user_id' })
  if (e2) return { probleme: REFUS }
  revalidatePath('/media-buying')
  return { ok: true }
}

// « Enregistrer l'indicateur » : une formule entre des indicateurs. Il devient une colonne au choix, sur les trois onglets.
export async function enregistrerIndicateur(v: { nom: string; formule: unknown; format: string; description: string }): Promise<{ indicateur: Indicateur } | { probleme: string }> {
  const m = await moi()
  if (!m) return { probleme: 'Reconnecte-toi à Rubis.' }
  const nom = String(v?.nom ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
  if (!nom) return { probleme: 'Donne un nom à l’indicateur.' }
  if (COLONNES.some((c) => c.nom.toLowerCase() === nom.toLowerCase())) return { probleme: 'Ce nom est déjà celui d’une colonne de Rubis : choisis-en un autre.' }
  const formule = lireFormule(v?.formule)
  // Une formule qui ne se calcule pas (un signe en trop, une parenthèse ouverte) ne s'enregistre pas.
  if (!formule || !formuleComplete(formule)) return { probleme: 'La formule n’est pas complète : un indicateur, un signe, un indicateur.' }
  const format: FormatIndicateur = v?.format === 'pourcentage' || v?.format === 'dollars' ? v.format : 'nombre'
  const description = String(v?.description ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  const { data, error } = await m.supabase.from('buying_indicateurs').upsert({ user_id: m.id, nom, formule, format, description }, { onConflict: 'user_id,nom' }).select('id').single()
  if (error || !data) return { probleme: REFUS }
  revalidatePath('/media-buying')
  return { indicateur: { id: (data as { id: string }).id, nom, formule, format, description } }
}
