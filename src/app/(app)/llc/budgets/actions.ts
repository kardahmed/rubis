'use server'

// Les bons de commande et budgets Ads de la LLC (demande d'Ahmad du 31/12/2026) : ouvrir un budget, y rattacher des campagnes
// du client, le terminer ou le rouvrir.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { estIdentifiant } from '@/lib/donnees'
import { lireBudgetLlc, lireClientLlc } from '@/lib/donnees-llc'
import { lireCentimes, lireDecimal, saisies } from '@/lib/format'
import { utilisateur } from '@/lib/supabase/server'
import type { Etat } from '@/lib/types'

const SESSION = 'Ta session a expiré. Reconnecte-toi, puis réessaie.'
const DATE = /^\d{4}-\d{2}-\d{2}$/
const fiche = (clientId: string) => `/llc/clients/${clientId}?onglet=budgets`

export async function ouvrirBudgetLlc(_: Etat, formData: FormData): Promise<Etat> {
  const valeurs = saisies(formData)
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION, valeurs }
  const client = await lireClientLlc(String(formData.get('client_id') ?? ''))
  if (!client) return { erreur: 'Ce client est introuvable.', valeurs }
  const genre = formData.get('genre') === 'avance' ? 'avance' : 'bc'
  const factureId = String(formData.get('facture_id') ?? '')
  if (genre === 'avance' && !estIdentifiant(factureId)) return { erreur: 'Choisis la facture payée d’avance.', valeurs }
  const date = String(formData.get('date') ?? '')
  if (!DATE.test(date)) return { erreur: 'Donne la date.', valeurs }
  const budget = lireCentimes(formData.get('budget'))
  if (budget <= 0) return { erreur: 'Donne le budget vendu au client.', valeurs }
  const commission = lireDecimal(formData.get('commission_pct'), -1)
  const part = lireDecimal(formData.get('part_pct'), -1)
  const transaction = lireDecimal(formData.get('transaction_pct'), -1)
  if (commission < 0) return { erreur: 'Donne la commission, entre 0 et 100 %.', valeurs }
  if (part <= 0) return { erreur: 'Donne la part dépensée en pub, plus de 0 et au plus 100 %.', valeurs }
  if (transaction < 0) return { erreur: 'Donne les frais de transaction, entre 0 et 100 %.', valeurs }
  const taux = client.devise === 'USD' ? 1 : lireDecimal(formData.get('taux'), 0, 1000)
  if (taux <= 0) return { erreur: 'Donne le prix du dollar : combien de dollars pour 1 €.', valeurs }

  const { data, error } = await supabase.rpc('llc_ouvrir_budget', {
    p_client: client.id,
    p_genre: genre,
    p_facture: genre === 'avance' ? factureId : null,
    p_date: date,
    p_devise: client.devise,
    p_budget: budget,
    p_commission: commission,
    p_part: part,
    p_taux: taux,
    p_transaction: transaction,
  })
  if (error || !data) {
    const message = error?.message ?? ''
    if (/duplicate|unique/i.test(message)) return { erreur: 'Cette facture a déjà ouvert un budget.', valeurs }
    if (/facture/.test(message)) return { erreur: 'Cette facture ne peut pas ouvrir de budget : elle doit être validée et à ce client.', valeurs }
    return { erreur: 'Le budget n’a pas pu être ouvert. Réessaie.', valeurs }
  }
  revalidatePath('/llc', 'layout')
  redirect(fiche(client.id))
}

// Les campagnes du client rattachées à ce budget : les cochées le rejoignent, les décochées le quittent.
export async function lierCampagnesBudgetLlc(_: Etat, formData: FormData): Promise<Etat> {
  const { supabase, id: moi } = await utilisateur()
  if (!moi) return { erreur: SESSION }
  const budget = await lireBudgetLlc(String(formData.get('budget_id') ?? ''))
  if (!budget) return { erreur: 'Ce budget est introuvable.' }
  const ids = [...new Set(formData.getAll('ids').map(String))].filter((x) => /^\d{1,30}$/.test(x))
  const { error: retirees } = await supabase.from('llc_meta_campagnes').update({ budget_id: null }).eq('budget_id', budget.id)
  if (retirees) return { erreur: 'Les campagnes n’ont pas pu être rattachées. Réessaie.' }
  if (ids.length) {
    const { error } = await supabase.from('llc_meta_campagnes').update({ budget_id: budget.id }).eq('client_id', budget.client_id).in('meta_campagne_id', ids)
    if (error) return { erreur: 'Les campagnes n’ont pas pu être rattachées. Réessaie.' }
  }
  revalidatePath('/llc', 'layout')
  redirect(fiche(budget.client_id))
}

export async function changerEtatBudgetLlc(formData: FormData) {
  const { supabase, id: moi } = await utilisateur()
  const budget = moi ? await lireBudgetLlc(String(formData.get('id') ?? '')) : null
  if (!budget) redirect('/llc/clients')
  const etat = formData.get('etat') === 'termine' ? 'termine' : 'ouvert'
  await supabase.from('llc_budgets').update({ etat }).eq('id', budget.id)
  revalidatePath('/llc', 'layout')
  redirect(fiche(budget.client_id))
}
