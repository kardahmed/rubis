import { estIdentifiant } from './donnees'
import { createClient } from './supabase/server'

// Les demandes reçues depuis les formulaires d'ahmatkard.com (maquette validée le 27/12/2026).
export const ETATS_DEMANDE = [
  { valeur: 'nouvelle', label: 'Nouvelle', onglet: 'Nouvelles' },
  { valeur: 'contactee', label: 'Contactée', onglet: 'Contactées' },
  { valeur: 'client', label: 'Devenue client', onglet: 'Devenues clients' },
  { valeur: 'sans_suite', label: 'Sans suite', onglet: 'Sans suite' },
] as const
export type EtatDemandeSite = (typeof ETATS_DEMANDE)[number]['valeur']

export type DemandeSite = {
  id: string
  formulaire: string
  besoin: string
  nom: string
  societe: string
  email: string
  telephone: string
  message: string
  reponses: { question: string; reponse: string }[]
  langue: string
  etat: EtatDemandeSite
  client_id: string | null
  created_at: string
}
const COLONNES = 'id,formulaire,besoin,nom,societe,email,telephone,message,reponses,langue,etat,client_id,created_at'

export async function listerDemandesSite(): Promise<DemandeSite[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('demandes_site').select(COLONNES).order('created_at', { ascending: false })
  if (error) throw new Error(`Lecture des demandes du site : ${error.message}`)
  return data as DemandeSite[]
}

export async function lireDemandeSite(id: string): Promise<DemandeSite | null> {
  if (!estIdentifiant(id)) return null
  const supabase = await createClient()
  const { data } = await supabase.from('demandes_site').select(COLONNES).eq('id', id).maybeSingle()
  return data as DemandeSite | null
}

// Le compteur du menu : les demandes que je n'ai pas encore traitées.
export async function compterDemandesSite(): Promise<number> {
  const supabase = await createClient()
  const { count } = await supabase.from('demandes_site').select('id', { count: 'exact', head: true }).eq('etat', 'nouvelle')
  return count ?? 0
}

const QUAND = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Algiers', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export const quandFr = (instant: string) => QUAND.format(new Date(instant)).replace(' ', ', ').replace(',,', ',')
