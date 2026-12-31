// Les encaissements de l'auto-entreprise, pour les cartes par moyen de paiement (30/12/2026) : chaque paiement à sa date.
import { createClient } from './supabase/server'

export type EncaissementAE = { id: string; client_id: string; mode: string; montant: number; date: string; cheque_statut: string | null }

export async function listerEncaissementsAE(clientId?: string): Promise<EncaissementAE[]> {
  const supabase = await createClient()
  const q = supabase.from('paiements_vue').select('id,client_id,mode,montant,date,cheque_statut').order('date', { ascending: false })
  const { data, error } = await (clientId ? q.eq('client_id', clientId) : q)
  if (error) throw new Error(`Lecture des encaissements : ${error.message}`)
  // Un chèque rejeté n'est pas encaissé.
  return ((data ?? []) as EncaissementAE[]).filter((p) => p.cheque_statut !== 'rejete').map((p) => ({ ...p, montant: Number(p.montant) }))
}
