import { cache } from 'react'
import { createClient } from './supabase/server'

// Les campagnes de Meta attribuées à un client de la LLC (demande d'Ahmad du 30/12/2026) : elles ne comptent que dans la LLC,
// jamais dans les chiffres, le chiffre d'affaires ni la fiscalité de l'auto-entreprise. Vide tant que la table n'existe pas.
export const campagnesDeLaLlc = cache(async (): Promise<Set<string>> => {
  const supabase = await createClient()
  const ids = new Set<string>()
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supabase.from('llc_meta_campagnes').select('meta_campagne_id').order('meta_campagne_id').range(de, de + 999)
    if (error) return ids
    const page = (data ?? []) as { meta_campagne_id: string }[]
    for (const x of page) ids.add(x.meta_campagne_id)
    if (page.length < 1000) return ids
  }
})
