'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { saisies, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

// Le choix reçu s'il est dans la liste, sinon le choix par défaut.
const parmi = <T extends string>(liste: readonly T[], recu: FormDataEntryValue | null, defaut: T): T => liste.find((x) => x === recu) ?? defaut

// Crée un client, ou le met à jour quand le formulaire porte son identifiant.
export async function enregistrerClient(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis enregistre de nouveau.', valeurs }

  // Les réglages de son espace. La gestion ne se règle que s'il paie la pub sur son propre compte,
  // et le plan média que pour une agence partenaire. Une agence qui crée tout voit toujours ses ad sets et ses ads.
  const type = parmi(['pro', 'particulier', 'agence'] as const, formData.get('type'), 'pro')
  const budget_ads = parmi(['avance', 'bc', 'compte_client'] as const, formData.get('budget_ads'), 'avance')
  const gestion = budget_ads === 'compte_client' ? parmi(['fixe', 'pourcentage'] as const, formData.get('gestion'), 'fixe') : null
  let gestion_pct: number | null = null
  if (gestion === 'pourcentage') {
    const saisi = String(formData.get('gestion_pct') ?? '').replace(/\s/g, '').replace(',', '.')
    const pct = saisi ? Math.round(Number(saisi) * 100) / 100 : NaN
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) return { erreur: 'Saisis le pourcentage de ta gestion, entre 0 et 100.', valeurs }
    gestion_pct = pct
  }
  const plan_agence = type === 'agence' ? parmi(['rien', 'campagnes', 'tout'] as const, formData.get('plan_agence'), 'rien') : null
  const voit = parmi(['caches', 'visibles', 'resultats'] as const, formData.get('voit_adsets'), 'caches')
  const voit_adsets = plan_agence === 'tout' && voit === 'caches' ? 'visibles' : voit

  const fiche = {
    type,
    budget_ads,
    gestion,
    gestion_pct,
    plan_agence,
    voit_adsets,
    nom: texte(formData.get('nom'), 160),
    nif: texte(formData.get('nif'), 40),
    nis: texte(formData.get('nis'), 40),
    rc: texte(formData.get('rc'), 60),
    article_imposition: texte(formData.get('article_imposition'), 40),
    contact: texte(formData.get('contact'), 120),
    adresse: texte(formData.get('adresse'), 240),
    telephone: texte(formData.get('telephone'), 40),
    email: texte(formData.get('email'), 160),
    mode_paiement: (['cheque', 'virement', 'especes'] as const).find((m) => m === formData.get('mode_paiement')) ?? null,
  }
  if (!fiche.nom) return { erreur: 'Saisis le nom ou la raison sociale du client.', valeurs }

  const id = String(formData.get('id') ?? '')
  let cible = id
  if (id) {
    if (!estIdentifiant(id)) return { erreur: 'Ce client est introuvable.', valeurs }
    const { error } = await supabase.from('clients').update(fiche).eq('id', id)
    if (error) return { erreur: 'Le client n’a pas pu être enregistré. Réessaie.', valeurs }
  } else {
    const { data, error } = await supabase.from('clients').insert(fiche).select('id').single()
    if (error || !data) return { erreur: 'Le client n’a pas pu être enregistré. Réessaie.', valeurs }
    cible = data.id as string
  }

  // Le groupe se désigne par son nom : il est créé s'il n'existe pas, et un nom vide sort le client de son groupe.
  const { error: rangement } = await supabase.rpc('ranger_client', { p_client: cible, p_groupe: texte(formData.get('groupe'), 120) })
  if (rangement) return { erreur: 'Le client est enregistré, mais son groupe n’a pas pu l’être. Réessaie.', valeurs }

  // Toutes les pages sous /clients (liste, fiches, groupes) se mettent à jour.
  revalidatePath('/clients', 'layout')
  redirect(`/clients/${cible}`)
}

// Renomme un groupe de sociétés.
export async function renommerGroupe(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Ce groupe est introuvable.', valeurs }
  const nom = texte(formData.get('nom'), 120)
  if (!nom) return { erreur: 'Saisis le nom du groupe.', valeurs }
  const { error } = await supabase.from('groupes').update({ nom }).eq('id', id)
  if (error) return { erreur: error.code === '23505' ? 'Un autre groupe porte déjà ce nom.' : 'Le groupe n’a pas pu être renommé. Réessaie.', valeurs }
  // Toutes les pages sous /clients (liste, fiches, groupes) se mettent à jour.
  revalidatePath('/clients', 'layout')
  redirect(`/clients/groupe/${id}`)
}
