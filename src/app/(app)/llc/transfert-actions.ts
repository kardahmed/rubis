'use server'

// Transférer un client entre l'auto-entreprise et la LLC (spec B, 31/12/2026). Tout se fait dans la base, d'un seul coup :
// si une étape échoue, rien ne bouge.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { lireClient, lireProfil, listerAbonnements } from '@/lib/donnees'
import { lireClientLlc } from '@/lib/donnees-llc'
import { lireDecimal, saisies } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const SESSION = 'Ta session a expiré. Reconnecte-toi, puis réessaie.'
const arrondi = (n: number) => Math.round(n * 100) / 100

export async function transfererVersLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const client = await lireClient(String(formData.get('client_id') ?? ''))
  if (!client) return { erreur: 'Ce client est introuvable.', valeurs }
  if (client.en_llc) return { erreur: 'Ce client est déjà dans la LLC.', valeurs }
  const devise = formData.get('devise') === 'EUR' ? 'EUR' : 'USD'
  const taux = lireDecimal(formData.get('taux'), 0, 1000000)
  if (taux <= 0) return { erreur: `Donne le taux : combien de dinars pour 1 ${devise === 'EUR' ? '€' : '$'}.`, valeurs }

  // Ses abonnements, au prix et au coût de la page Abonnements, dans la devise de la LLC.
  const [abonnements, profil] = await Promise.all([listerAbonnements(client.id), lireProfil()])
  const versDevise = (n: number, d: 'DZD' | 'USD') => arrondi(d === 'DZD' ? n / taux : devise === 'USD' || !profil.taux_dollar ? n : (n * profil.taux_dollar) / taux)
  const elements = abonnements.map((a) => ({
    id: a.id,
    elements: a.elements.map((e) => ({ nom: e.nom, prix: versDevise(e.prix, e.devise), cout: versDevise(e.achat + e.transaction, e.devise) })),
  }))

  const { data, error } = await supabase.rpc('transferer_vers_llc', { p_client: client.id, p_devise: devise, p_taux: taux, p_abonnements: elements })
  if (error || !data) {
    const message = error?.message ?? ''
    if (/LLC manquantes/.test(message)) return { erreur: 'Renseigne d’abord les informations de la LLC.', valeurs }
    if (/déjà/.test(message)) return { erreur: 'Ce client est déjà dans la LLC.', valeurs }
    return { erreur: 'Le transfert n’a pas pu se faire. Rien n’a bougé : réessaie.', valeurs }
  }
  revalidatePath('/', 'layout')
  redirect(`/llc/clients/${data as string}`)
}

export async function transfererVersAe(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const client = await lireClientLlc(String(formData.get('client_id') ?? ''))
  if (!client) return { erreur: 'Ce client est introuvable.', valeurs }
  if (client.en_ae) return { erreur: 'Ce client est déjà dans l’auto-entreprise.', valeurs }
  const taux = lireDecimal(formData.get('taux'), 0, 1000000)
  if (taux <= 0) return { erreur: `Donne le taux : combien de dinars pour 1 ${client.devise === 'EUR' ? '€' : '$'}.`, valeurs }

  const { data, error } = await supabase.rpc('transferer_vers_ae', { p_llc: client.id, p_taux: taux })
  if (error || !data) {
    const message = error?.message ?? ''
    if (/déjà/.test(message)) return { erreur: 'Ce client est déjà dans l’auto-entreprise.', valeurs }
    return { erreur: 'Le transfert n’a pas pu se faire. Rien n’a bougé : réessaie.', valeurs }
  }
  revalidatePath('/', 'layout')
  redirect(`/clients/${data as string}?onglet=infos`)
}
