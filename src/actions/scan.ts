'use server'

import { revalidatePath } from 'next/cache'
import { deposer, estAMoi, lireEnvoi, retirer, telecharger } from '@/lib/fichiers'
import { lectureActive, lireDocument, type ChampsCheque, type ChampsLus } from '@/lib/lecture'
import { apercu, garderCheque } from '@/lib/recadrage'
import { utilisateur } from '@/lib/supabase/server'

// `piece` : image jointe à un paiement, gardée sans lecture. `cheque` : gardée et lue.
// `client` et `carte` : lues pour remplir un formulaire, sans être gardées.
const GENRES = ['piece', 'cheque', 'client', 'carte'] as const
export type GenreScan = (typeof GENRES)[number]

export type ResultatScan = {
  erreur?: string
  // Chemin de l'image gardée, à enregistrer avec le paiement.
  chemin?: string
  // Champs lus sur le document, quand la lecture automatique a abouti.
  champs?: ChampsLus
  avis?: string
  // Aperçu de l'image gardée, quand elle a été recadrée sur le serveur (le chèque seul, à l'endroit).
  apercu?: string
}

export async function scanner(formData: FormData): Promise<ResultatScan> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.' }
  const genre = String(formData.get('genre') ?? '') as GenreScan
  if (!GENRES.includes(genre)) return { erreur: 'Ce document ne peut pas être scanné ici.' }
  const envoi = await lireEnvoi(formData.get('fichier'))
  if ('erreur' in envoi) return { erreur: envoi.erreur }

  const lecture = genre !== 'piece' && (await lectureActive())
  if ((genre === 'client' || genre === 'carte') && !lecture) return { erreur: 'La lecture automatique n’est pas activée.' }

  // Un chèque est lu d'abord : la lecture dit où il est sur la photo et comment le remettre à l'endroit.
  // On garde alors le chèque seul, sans la table autour.
  const champs = lecture ? await lireDocument(genre as 'cheque' | 'client' | 'carte', envoi.octets, envoi.format.type) : null
  let garde = envoi
  let vue: string | undefined
  if (genre === 'cheque' && champs && envoi.format.type !== 'application/pdf') {
    const c = champs as ChampsCheque
    const recadre = await garderCheque(envoi.octets, { cadre: c.cadre, rotation: c.rotation })
    if (recadre) {
      garde = { octets: recadre, format: { type: 'image/jpeg', extension: 'jpg' } as typeof envoi.format }
      vue = await apercu(recadre)
    }
  }

  let chemin: string | undefined
  if (genre === 'piece' || genre === 'cheque') {
    chemin = (await deposer(supabase, moi, 'paiements', garde.octets, garde.format)) ?? undefined
    if (!chemin) return { erreur: 'L’image n’a pas pu être enregistrée. Réessaie.' }
    // L'image remplacée est retirée du casier, sauf si un paiement enregistré la porte encore.
    const ancien = String(formData.get('ancien') ?? '')
    if (ancien && ancien !== chemin) {
      const encore = await Promise.all(
        (['justificatif', 'depot_justificatif', 'rejet_justificatif'] as const).map((colonne) => supabase.from('paiements').select('id').eq(colonne, ancien).limit(1)),
      )
      if (encore.every(({ data }) => data && data.length === 0)) await retirer(supabase, moi, ancien)
    }
  }
  if (!lecture) return { chemin }
  if (champs) return { chemin, champs, apercu: vue }
  return chemin
    ? { chemin, avis: 'L’image est jointe, mais la lecture automatique n’a pas abouti. Remplis les champs à la main.' }
    : { erreur: 'La lecture automatique n’a pas abouti. Remplis les champs à la main.' }
}

// Recadre un chèque déjà enregistré : garde le chèque seul, à l'endroit, à la place de la photo entière.
export async function recadrerCheque(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  if (!moi || !(await lectureActive())) return
  const id = String(formData.get('id') ?? '')
  const { data } = await supabase.from('paiements').select('id, facture_id, mode, justificatif').eq('id', id).maybeSingle()
  if (!data || data.mode !== 'cheque' || !data.justificatif || !estAMoi(data.justificatif, moi)) return
  const fichier = await telecharger(supabase, data.justificatif)
  if (!fichier || fichier.format.type === 'application/pdf') return
  const recadre = await garderCheque(fichier.octets)
  if (!recadre) return
  const chemin = await deposer(supabase, moi, 'paiements', recadre, { type: 'image/jpeg', extension: 'jpg' })
  if (!chemin) return
  const { error } = await supabase.from('paiements').update({ justificatif: chemin }).eq('id', data.id)
  if (error) return retirer(supabase, moi, chemin)
  await retirer(supabase, moi, data.justificatif)
  revalidatePath(`/factures/${data.facture_id}`)
}
