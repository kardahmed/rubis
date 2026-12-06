'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estDate } from '@/lib/calculs'
import { lirePret } from '@/lib/donnees-prets'
import { lireCentimes, lireMontant, saisies, texte } from '@/lib/format'
import type { DeviseCompte } from '@/lib/tresorerie'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const DEVISES: DeviseCompte[] = ['DZD', 'USD', 'EUR']
// Un montant en DA se lit sans centimes, un montant en devises avec.
const lireSelon = (v: FormDataEntryValue | null, devise: DeviseCompte) => (devise === 'DZD' ? lireMontant(v) : lireCentimes(v))

function finir(): never {
  revalidatePath('/prets')
  redirect('/prets')
}

// Nouveau prêt : à qui, la monnaie et le montant ; la date et la note sont facultatives.
export async function creerPret(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const qui = texte(formData.get('qui'), 120)
  if (!qui) return { erreur: 'Écris à qui tu as prêté.', valeurs }
  const devise = DEVISES.find((d) => d === formData.get('devise')) ?? 'DZD'
  const montant = lireSelon(formData.get('montant'), devise)
  if (montant <= 0) return { erreur: 'Saisis le montant prêté.', valeurs }
  const date = String(formData.get('date') ?? '')
  if (date && !estDate(date)) return { erreur: 'La date du prêt n’est pas valide.', valeurs }
  const { error } = await supabase.from('prets').insert({ qui, devise, montant, date: date || null, note: texte(formData.get('note'), 240) })
  if (error) return { erreur: 'Le prêt n’a pas pu être enregistré. Réessaie.', valeurs }
  finir()
}

// Remboursement : on peut rendre en plusieurs fois, jamais plus que ce qui reste.
export async function rembourser(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', valeurs }
  const pret = await lirePret(String(formData.get('pret') ?? ''))
  if (!pret) return { erreur: 'Ce prêt est introuvable.', valeurs }
  if (pret.reste <= 0) return { erreur: 'Ce prêt est déjà remboursé.', valeurs }
  const montant = lireSelon(formData.get('montant'), pret.devise)
  if (montant <= 0) return { erreur: 'Saisis le montant rendu.', valeurs }
  if (montant > pret.reste) return { erreur: 'Le montant dépasse ce qui reste à rendre.', valeurs }
  const date = String(formData.get('date') ?? '')
  if (!estDate(date)) return { erreur: 'Saisis la date du remboursement.', valeurs }
  const { error } = await supabase.from('remboursements').insert({ pret_id: pret.id, montant, date })
  if (error) return { erreur: /dépasse/.test(error.message) ? 'Le montant dépasse ce qui reste à rendre.' : 'Le remboursement n’a pas pu être enregistré. Réessaie.', valeurs }
  finir()
}
