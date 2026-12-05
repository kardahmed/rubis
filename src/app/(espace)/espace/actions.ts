'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { OBJECTIFS, PLATEFORMES, partiesObjectif } from '@/lib/ads'
import { estIdentifiant } from '@/lib/donnees'
import { lireMontant, saisies, texte } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const SESSION = 'Votre session a expiré. Reconnectez-vous, puis réessayez.'

// Actions de l'espace d'un client. Chacune passe par une fonction « espace_… » de la base,
// qui retrouve le client d'après le compte connecté : rien ne vient du formulaire pour dire qui il est.

// Le client dit « C'est fait » pour le partage des accès d'une plateforme.
export async function accesFait(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const plateforme = PLATEFORMES.find((p) => p === formData.get('plateforme'))
  if (!moi || !plateforme) return
  await supabase.rpc('espace_acces_fait', { p_plateforme: plateforme })
  revalidatePath('/espace', 'layout')
}

// Une entreprise crée son bon de commande : le budget seulement. Il attend l'accord de son agence.
export async function creerBonDeCommande(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const budget = lireMontant(formData.get('budget'))
  if (budget <= 0) return { erreur: 'Indiquez votre budget publicitaire.', valeurs }
  const { data, error } = await supabase.rpc('espace_creer_bc', { p_budget: budget })
  if (error || !data)
    return { erreur: /attendent/.test(error?.message ?? '') ? 'Plusieurs bons de commande attendent déjà la réponse de votre agence.' : 'Le bon de commande n’a pas pu être créé. Réessayez.', valeurs }
  revalidatePath('/espace', 'layout')
  redirect(`/espace/devis/bc/${data as string}`)
}

// Une entreprise demande une campagne, champ par champ. La demande arrive dans ma file « À valider ».
export async function demanderCampagne(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const plateforme = PLATEFORMES.find((p) => p === formData.get('plateforme'))
  const objectif = OBJECTIFS.find((o) => o.nom === formData.get('objectif'))?.nom
  const lieu = texte(formData.get('lieu'), 80)
  const zone = texte(formData.get('zone'), 400)
  if (!plateforme) return { erreur: 'Choisissez la plateforme.', valeurs }
  if (!objectif || !lieu) return { erreur: 'Choisissez l’objectif de campagne, le lieu de conversion et l’objectif de performance.', valeurs }
  if (!zone || zone.startsWith('sauf')) return { erreur: 'Choisissez au moins un lieu à inclure.', valeurs }
  const budget = lireMontant(formData.get('budget'))
  const date = (n: string) => (/^\d{4}-\d{2}-\d{2}$/.test(String(formData.get(n) ?? '')) ? String(formData.get(n)) : '')
  const debut = date('debut')
  const fin = date('fin')
  if (debut && fin && fin < debut) return { erreur: 'La fin prévue doit venir après le début.', valeurs }
  const fr = (j: string) => j.split('-').reverse().join('/')
  const bc = texte(formData.get('bc_label'), 120)
  const lignes = [
    `Plateforme : ${plateforme}`,
    `Objectif de campagne : ${partiesObjectif(objectif).campagne}`,
    `Lieu de conversion : ${lieu}`,
    `Objectif de performance : ${partiesObjectif(objectif).performance}`,
    `Zone : ${zone}`,
    budget > 0 ? `Budget souhaité : ${budget.toLocaleString('fr-FR').replace(/\u202f/g, ' ')} DA` : '',
    bc ? `Bon de commande : ${bc}` : '',
    debut ? `Début souhaité : ${fr(debut)}` : '',
    fin ? `Fin prévue : ${fr(fin)}` : '',
    texte(formData.get('lien'), 300) ? `Lien de destination : ${texte(formData.get('lien'), 300)}` : '',
    texte(formData.get('drive'), 300) ? `Visuels : ${texte(formData.get('drive'), 300)}` : '',
    texte(formData.get('texte'), 600) ? `Précisions : ${texte(formData.get('texte'), 600)}` : '',
  ].filter(Boolean)
  const { error } = await supabase.rpc('espace_demander_campagne', { p_texte: lignes.join('\n') })
  if (error) return { erreur: /attendent/.test(error.message) ? 'Plusieurs demandes attendent déjà la réponse de votre agence.' : 'Votre demande n’a pas pu être envoyée. Réessayez.', valeurs }
  revalidatePath('/espace', 'layout')
  redirect('/espace/demandes')
}

// Le client accepte un devis envoyé par son agence : son accord est enregistré avec sa date.
export async function accepterDevis(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const id = String(formData.get('id') ?? '')
  if (!estIdentifiant(id)) return { erreur: 'Ce devis est introuvable.' }
  const { error } = await supabase.rpc('espace_accepter_devis', { p_devis: id })
  if (error)
    return {
      erreur: /expiré/.test(error.message)
        ? 'Cette offre a expiré : demandez un nouveau devis à votre agence.'
        : /attend pas/.test(error.message)
          ? 'Ce devis n’attend plus votre accord.'
          : 'Votre accord n’a pas pu être enregistré. Réessayez.',
    }
  revalidatePath('/espace', 'layout')
  return { ok: 'Votre accord est enregistré.' }
}
