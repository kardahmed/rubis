'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { estNombre, lireDecimal, lireEntier, saisies, texte } from '@/lib/format'
import { lireClientLlc } from '@/lib/donnees-llc'
import { listerChoixCampagnesLlc } from '@/lib/donnees-llc-campagnes'
import { estDeviseLlc, estPaiementLlc } from '@/lib/llc'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const SESSION = 'Ta session a expiré. Reconnecte-toi, puis réessaie.'

// Les informations de la LLC : une seule ligne, créée au premier enregistrement.
export async function enregistrerLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const fiche = {
    user_id: moi,
    nom: texte(formData.get('nom'), 160),
    pays: texte(formData.get('pays'), 80),
    adresse: texte(formData.get('adresse'), 240),
    email: texte(formData.get('email'), 160),
    telephone: texte(formData.get('telephone'), 40),
    ein: texte(formData.get('ein'), 40),
    virement_usd: texte(formData.get('virement_usd'), 600),
    virement_eur: texte(formData.get('virement_eur'), 600),
    prefixe: texte(formData.get('prefixe'), 20),
    prochain: Math.max(1, lireEntier(formData.get('prochain'), 1, 999999)),
    prefixe_devis: texte(formData.get('prefixe_devis'), 20),
    prochain_devis: Math.max(1, lireEntier(formData.get('prochain_devis'), 1, 999999)),
    prefixe_bc: texte(formData.get('prefixe_bc'), 20),
    prochain_bc: Math.max(1, lireEntier(formData.get('prochain_bc'), 1, 999999)),
    prefixe_avoir: texte(formData.get('prefixe_avoir'), 20),
    prochain_avoir: Math.max(1, lireEntier(formData.get('prochain_avoir'), 1, 999999)),
    updated_at: new Date().toISOString(),
  }
  if (!fiche.nom) return { erreur: 'Donne le nom de la LLC.', valeurs }
  if (!fiche.prefixe) return { erreur: 'Donne le début des numéros des factures (par exemple « INV 2026- »).', valeurs }
  if (!fiche.prefixe_devis) return { erreur: 'Donne le début des numéros des devis (par exemple « QUO 2026- »).', valeurs }
  if (!fiche.prefixe_bc) return { erreur: 'Donne le début des numéros des bons de commande (par exemple « PO 2026- »).', valeurs }
  if (!fiche.prefixe_avoir) return { erreur: 'Donne le début des numéros des avoirs (par exemple « CN 2026- »).', valeurs }
  const { error } = await supabase.from('llc').upsert(fiche, { onConflict: 'user_id' })
  if (error) return { erreur: 'Les informations de la LLC n’ont pas pu être enregistrées. Réessaie.', valeurs }
  revalidatePath('/llc', 'layout')
  return { ok: 'Informations de la LLC enregistrées.', valeurs }
}

// Un client de la LLC : son nom, son pays, sa devise, sa façon de payer par défaut (elle peut rester non renseignée),
// sa marge et ses frais de transaction en % (30/12/2026, 0 par défaut).
function lireClient(formData: FormData) {
  const devise = String(formData.get('devise') ?? '')
  const paiement = String(formData.get('paiement') ?? '')
  return {
    nom: texte(formData.get('nom'), 160),
    pays: texte(formData.get('pays'), 80),
    adresse: texte(formData.get('adresse'), 240),
    email: texte(formData.get('email'), 160),
    numero_fiscal: texte(formData.get('numero_fiscal'), 60),
    devise: estDeviseLlc(devise) ? devise : null,
    paiement: estPaiementLlc(paiement) ? paiement : null,
    marge_pct: Math.round(lireDecimal(formData.get('marge_pct'), 0, 1000) * 100) / 100,
    frais_pct: Math.round(lireDecimal(formData.get('frais_pct'), 0, 100) * 100) / 100,
  }
}
const pourcentagesLus = (formData: FormData) => estNombre(formData.get('marge_pct')) && estNombre(formData.get('frais_pct'))

export async function creerClientLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const client = lireClient(formData)
  if (!client.nom) return { erreur: 'Donne le nom du client.', valeurs }
  if (!client.devise) return { erreur: 'Choisis sa devise.', valeurs }
  if (!pourcentagesLus(formData)) return { erreur: 'Saisis la marge et les frais en chiffres, par exemple 6 ou 2,5.', valeurs }
  const { error } = await supabase.from('llc_clients').insert(client)
  if (error) return { erreur: 'Le client n’a pas pu être enregistré. Réessaie.', valeurs }
  revalidatePath('/llc/clients')
  redirect('/llc/clients')
}

export async function modifierClientLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Ce client est introuvable.', valeurs }
  const client = lireClient(formData)
  if (!client.nom) return { erreur: 'Donne le nom du client.', valeurs }
  if (!client.devise) return { erreur: 'Choisis sa devise.', valeurs }
  if (!pourcentagesLus(formData)) return { erreur: 'Saisis la marge et les frais en chiffres, par exemple 6 ou 2,5.', valeurs }
  const { error } = await supabase.from('llc_clients').update(client).eq('id', id)
  if (error) return { erreur: 'Le client n’a pas pu être enregistré. Réessaie.', valeurs }
  revalidatePath('/llc', 'layout')
  redirect(`/llc/clients/${id}`)
}

// Les campagnes de Meta d'un client de la LLC (30/12/2026) : celles cochées sont à lui, celles décochées le quittent.
// Une campagne n'appartient qu'à un seul client : attribuée ailleurs (client sans bon de commande, interne, autre client de la
// LLC), elle est déplacée chez lui. Seulement les campagnes de 2026 ; celle d'un bon de commande ne se déplace pas d'ici.
export async function attribuerCampagnesLlc(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const client = await lireClientLlc(String(formData.get('client_id') ?? ''))
  if (!client) return { erreur: 'Ce client est introuvable.' }
  const coches = new Set(formData.getAll('meta').map(String).filter((x) => /^\d{1,32}$/.test(x)))
  const choix = await listerChoixCampagnesLlc(client.id)
  const actuelles = new Set(choix.filter((c) => c.coche).map((c) => c.id))
  const aAjouter = choix.filter((c) => !c.bloquee && !c.coche && coches.has(c.id)).map((c) => c.id)
  const aRetirer = [...actuelles].filter((x) => !coches.has(x))
  if (aAjouter.length) {
    const { error } = await supabase.from('llc_meta_campagnes').upsert(
      aAjouter.map((id) => ({ meta_campagne_id: id, client_id: client.id })),
      { onConflict: 'user_id,meta_campagne_id' },
    )
    if (error) return { erreur: 'Les campagnes n’ont pas pu être attribuées. Réessaie.' }
    // Elles sortent de l'auto-entreprise : plus rattachées à un client sans bon de commande, plus internes.
    const [a, b] = await Promise.all([supabase.from('meta_clients').delete().in('meta_campagne_id', aAjouter), supabase.from('meta_internes').delete().in('meta_campagne_id', aAjouter)])
    if (a.error || b.error) return { erreur: 'Les campagnes sont attribuées, mais elles n’ont pas pu quitter l’auto-entreprise. Réessaie.' }
  }
  if (aRetirer.length) {
    const { error } = await supabase.from('llc_meta_campagnes').delete().eq('client_id', client.id).in('meta_campagne_id', aRetirer)
    if (error) return { erreur: 'Les campagnes décochées n’ont pas pu être retirées. Réessaie.' }
  }
  revalidatePath('/', 'layout')
  redirect(`/llc/clients/${client.id}?onglet=campagnes`)
}
