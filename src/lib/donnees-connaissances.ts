import { CHAMPS_CONNAISSANCE, type Connaissance } from './connaissances'
import { createClient } from './supabase/server'

// Les connaissances de Nigrou, dans leur ordre : celles à valider d'abord (les plus récentes en tête), puis les autres.
// « null » : la base n'a pas encore la table.
export async function listerConnaissances(): Promise<Connaissance[] | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('nigrou_connaissances').select(CHAMPS_CONNAISSANCE).order('cree_le', { ascending: false }).order('rang').limit(500)
  if (error) return null
  const ordre = { valider: 0, validee: 1, perimee: 2, refusee: 3 } as const
  return (data as unknown as Connaissance[]).sort((a, b) => ordre[a.etat] - ordre[b.etat] || b.cree_le.localeCompare(a.cree_le) || a.rang - b.rang)
}

export async function lireConnaissance(id: string): Promise<Connaissance | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null
  const supabase = await createClient()
  const { data } = await supabase.from('nigrou_connaissances').select(CHAMPS_CONNAISSANCE).eq('id', id).maybeSingle()
  return (data as unknown as Connaissance | null) ?? null
}

// Celles dont Nigrou se sert : validées, pour Meta ou pour toutes les plateformes, les plus anciennes validations d'abord.
export async function connaissancesValidees(): Promise<Connaissance[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('nigrou_connaissances').select(CHAMPS_CONNAISSANCE).eq('etat', 'validee').in('plateforme', ['meta', 'toutes']).order('decidee_le').limit(40)
  return error ? [] : (data as unknown as Connaissance[])
}
