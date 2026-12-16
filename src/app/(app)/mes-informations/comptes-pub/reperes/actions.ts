'use server'

import { listerCampagnesMeta } from '@/lib/donnees-campagnes-meta'
import { lireReperes } from '@/lib/donnees-reperes'
import { utilisateur } from '@/lib/supabase/server'

const SESSION = 'Ta session a expiré. Reconnecte-toi, puis réessaie.'
// Un coût se garde à quatre chiffres après la virgule : « 0,0008 $ » par ThruPlay.
const arrondi = (n: number) => Math.round(n * 10000) / 10000

// « Ton coût du planning » d'un repère (ligne 7) : enregistré dès qu'on quitte la case. Vide : il s'efface.
export async function enregistrerCoutRepere(cle: string, cout: number | null): Promise<{ erreur?: string }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  if (typeof cle !== 'string' || cle.length > 200 || cle.split('|').length !== 3) return { erreur: 'Ce repère est introuvable.' }
  if (cout === null || !Number.isFinite(cout) || !(cout > 0)) {
    const { error } = await supabase.from('reperes_couts').delete().eq('cle', cle)
    return error ? { erreur: 'Le coût n’a pas pu être effacé. Réessaie.' } : {}
  }
  if (cout > 100000) return { erreur: 'Ce coût est trop grand.' }
  const { error } = await supabase.from('reperes_couts').upsert({ cle, cout: arrondi(cout), modifie_le: new Date().toISOString() }, { onConflict: 'user_id,cle' })
  return error ? { erreur: 'Le coût n’a pas pu être enregistré. Réessaie.' } : {}
}

// « Prendre les repères comme coûts du planning » : chaque repère (5 campagnes au moins) donne son coût du milieu,
// celui que la moitié de mes campagnes passées a tenu. Les coûts sans repère ne changent pas.
export async function prendreReperes(): Promise<{ couts?: Record<string, number>; erreur?: string }> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const reperes = await lireReperes(await listerCampagnesMeta())
  const lignes = reperes.liste.filter((r) => r.median !== null).map((r) => ({ cle: r.cle, cout: arrondi(r.median!), modifie_le: new Date().toISOString() }))
  if (lignes.length === 0) return { erreur: 'Aucun repère pour l’instant : il faut au moins 5 campagnes pour un même objectif et un même pays.' }
  const { error } = await supabase.from('reperes_couts').upsert(lignes, { onConflict: 'user_id,cle' })
  if (error) return { erreur: 'Les coûts n’ont pas pu être enregistrés. Réessaie.' }
  return { couts: { ...reperes.couts, ...Object.fromEntries(lignes.map((l) => [l.cle, l.cout])) } }
}
