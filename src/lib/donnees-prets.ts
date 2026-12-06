// Lectures des prêts : la liste avec ce qui a été rendu et ce qui reste, et les taux pour compter les devises en DA.
import { estIdentifiant, lireProfil } from './donnees'
import type { Pret } from './prets'
import type { Taux } from './projets'
import { createClient } from './supabase/server'

const COLONNES = 'id,qui,devise,montant,date,note,created_at,rendu,reste,dernier'

const enPret = (l: Record<string, unknown>): Pret => ({
  ...(l as Pret),
  montant: Number(l.montant),
  rendu: Number(l.rendu),
  reste: Number(l.reste),
  note: String(l.note ?? ''),
})

// Les prêts en cours d'abord (le plus récent en tête), puis les remboursés.
export async function lirePrets(): Promise<{ prets: Pret[]; taux: Taux }> {
  const supabase = await createClient()
  const [{ data, error }, profil] = await Promise.all([
    supabase.from('prets_vue').select(COLONNES).order('created_at', { ascending: false }),
    lireProfil(),
  ])
  if (error) throw new Error(`Lecture des prêts : ${error.message}`)
  return {
    prets: (data ?? []).map(enPret),
    taux: { usd: profil.taux_dollar ? Number(profil.taux_dollar) : null, eur: profil.taux_euro ? Number(profil.taux_euro) : null },
  }
}

export async function lirePret(id: string): Promise<Pret | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('prets_vue').select(COLONNES).eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture du prêt : ${error.message}`)
  return data ? enPret(data) : null
}
