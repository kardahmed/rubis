// Lectures de la LLC : ses informations et ses clients. Ses tables sont à part de celles de l'auto-entreprise.
import { estIdentifiant } from './donnees'
import { LLC_VIDE, type ClientLlc, type Llc } from './llc'
import { createClient } from './supabase/server'

// Ses informations : vides tant qu'il ne les a pas enregistrées.
export async function lireLlc(): Promise<Llc> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc').select('nom,pays,adresse,email,telephone,ein,virement_usd,virement_eur').maybeSingle()
  if (error) throw new Error(`Lecture des informations de la LLC : ${error.message}`)
  return data ? (data as Llc) : LLC_VIDE
}

export async function listerClientsLlc(): Promise<ClientLlc[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_clients').select('id,nom,pays,adresse,email,numero_fiscal,devise,paiement,created_at').order('nom')
  if (error) throw new Error(`Lecture des clients de la LLC : ${error.message}`)
  return (data ?? []) as ClientLlc[]
}

export async function lireClientLlc(id: string): Promise<ClientLlc | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_clients').select('id,nom,pays,adresse,email,numero_fiscal,devise,paiement,created_at').eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture du client de la LLC : ${error.message}`)
  return (data as ClientLlc | null) ?? null
}
