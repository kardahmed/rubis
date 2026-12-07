import type { AudienceMeta } from './meta'
import { lireAudience } from './meta'
import type { TypeAudience } from './meta-audiences'
import { createClient } from './supabase/server'

// Les audiences Meta lues par Rubis, leurs clients, mes ciblages enregistrés.

export type AudienceRubis = {
  id: string
  compte_id: string
  nom: string
  type: TypeAudience
  taille_basse: number | null
  taille_haute: number | null
  etat: string
  pret: boolean
  maj_le: string | null
  client_id: string | null
}
export type EnregistreeMeta = { id: string; compte_id: string; nom: string; ciblage: Record<string, unknown> }
export type Ciblage = { id: string; nom: string; client_id: string | null; audience: AudienceMeta; created_at: string }
// Ce qu'un plan voit d'une audience : son nom, son type et sa taille.
export type AudienceDuClient = { nom: string; type: TypeAudience; taille_basse: number | null; taille_haute: number | null }
export type CiblageDuClient = { id: string; nom: string; audience: AudienceMeta }

export async function listerAudiences() {
  const supabase = await createClient()
  const [a, e, c, comptes, clients] = await Promise.all([
    supabase.from('meta_audiences').select('id,compte_id,nom,type,taille_basse,taille_haute,etat,pret,maj_le,client_id').order('nom'),
    supabase.from('meta_audiences_enregistrees').select('id,compte_id,nom,ciblage').order('nom'),
    supabase.from('ciblages').select('id,nom,client_id,audience,created_at').order('nom'),
    supabase.from('meta_comptes').select('id,nom,devise,audiences_lues_le').eq('lu', true).order('nom'),
    supabase.from('clients').select('id,nom').order('nom'),
  ])
  for (const r of [a, e, c, comptes, clients]) if (r.error) throw new Error(`Lecture des audiences : ${r.error.message}`)
  return {
    audiences: (a.data ?? []) as AudienceRubis[],
    enregistrees: (e.data ?? []) as EnregistreeMeta[],
    ciblages: ((c.data ?? []) as Ciblage[]).map((x) => ({ ...x, audience: lireAudience(x.audience) })),
    comptes: (comptes.data ?? []) as { id: string; nom: string; devise: string; audiences_lues_le: string | null }[],
    clients: (clients.data ?? []) as { id: string; nom: string }[],
  }
}

// Les audiences et les ciblages d'un de mes clients, pour ses plans.
export async function audiencesDuClient(clientId: string): Promise<{ audiences: AudienceDuClient[]; ciblages: CiblageDuClient[] }> {
  const supabase = await createClient()
  const [a, c] = await Promise.all([
    supabase.from('meta_audiences').select('nom,type,taille_basse,taille_haute').eq('client_id', clientId).eq('pret', true).order('nom'),
    supabase.from('ciblages').select('id,nom,audience').eq('client_id', clientId).order('nom'),
  ])
  return {
    audiences: (a.data ?? []) as AudienceDuClient[],
    ciblages: ((c.data ?? []) as CiblageDuClient[]).map((x) => ({ ...x, audience: lireAudience(x.audience) })),
  }
}

// Les mêmes, pour une agence : seulement si ce client est à elle.
export async function audiencesClientAgence(clientId: string): Promise<{ audiences: AudienceDuClient[]; ciblages: CiblageDuClient[] }> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('espace_agence_audiences', { p_client: clientId })
  if (error || !data) return { audiences: [], ciblages: [] }
  const d = data as { audiences: AudienceDuClient[]; ciblages: CiblageDuClient[] }
  return { audiences: d.audiences ?? [], ciblages: (d.ciblages ?? []).map((x) => ({ ...x, audience: lireAudience(x.audience) })) }
}

// Les audiences d'un compte Meta, nom → identifiant, pour les envoyer dans un ciblage.
export async function audiencesDuCompte(compte: string, clientId: string): Promise<Map<string, string>> {
  const supabase = await createClient()
  const { data } = await supabase.from('meta_audiences').select('id,nom').eq('compte_id', compte).eq('client_id', clientId).eq('pret', true)
  return new Map(((data ?? []) as { id: string; nom: string }[]).map((x) => [x.nom, x.id]))
}
