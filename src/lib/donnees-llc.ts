// Lectures de la LLC : ses informations et ses clients. Ses tables sont à part de celles de l'auto-entreprise.
import { estIdentifiant } from './donnees'
import { LLC_VIDE, type ClientLlc, type FactureLlc, type Llc } from './llc'
import { createClient } from './supabase/server'

// Ses informations : vides tant qu'il ne les a pas enregistrées.
export async function lireLlc(): Promise<Llc> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc').select('nom,pays,adresse,email,telephone,ein,virement_usd,virement_eur,prefixe,prochain').maybeSingle()
  if (error) throw new Error(`Lecture des informations de la LLC : ${error.message}`)
  return data ? { ...(data as Llc), prochain: Number((data as Llc).prochain) } : LLC_VIDE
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

// ---------- Factures de la LLC (lot 2) ----------

const CHAMPS_FACTURE = 'id,client_id,statut,numero,date,echeance,devise,paiement,lien_stripe,objet,projet_id,created_at,llc_clients(nom,pays),llc_lignes(designation,detail,quantite,prix,position)'
type LigneBrute = { designation: string; detail: string; quantite: number | string; prix: number | string; position: number }
type FactureBrute = Omit<FactureLlc, 'lignes' | 'client_nom' | 'client_pays'> & { llc_clients: { nom: string; pays: string } | null; llc_lignes: LigneBrute[] | null }

const versFacture = ({ llc_clients, llc_lignes, ...f }: FactureBrute): FactureLlc => ({
  ...f,
  client_nom: llc_clients?.nom ?? '',
  client_pays: llc_clients?.pays ?? '',
  lignes: [...(llc_lignes ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((l) => ({ designation: l.designation, detail: l.detail, quantite: Number(l.quantite), prix: Number(l.prix) })),
})

// Les brouillons d'abord, puis les factures de la plus récente à la plus ancienne.
export async function listerFacturesLlc(): Promise<FactureLlc[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_factures').select(CHAMPS_FACTURE).order('date', { ascending: false }).order('created_at', { ascending: false })
  if (error) throw new Error(`Lecture des factures de la LLC : ${error.message}`)
  const factures = (data as unknown as FactureBrute[]).map(versFacture)
  return [...factures.filter((f) => f.statut === 'brouillon'), ...factures.filter((f) => f.statut !== 'brouillon')]
}

export async function lireFactureLlc(id: string): Promise<FactureLlc | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.from('llc_factures').select(CHAMPS_FACTURE).eq('id', id).maybeSingle()
  if (error) throw new Error(`Lecture de la facture de la LLC : ${error.message}`)
  return data ? versFacture(data as unknown as FactureBrute) : null
}
