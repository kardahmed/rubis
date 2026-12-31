// Les encaissements par moyen de paiement (demande d'Ahmad du 30/12/2026) : une carte par moyen, avec le montant et le nombre
// d'encaissements. L'auto-entreprise en DA (espèces, chèque, virement) ; la LLC dans chaque devise à part (plus Stripe) : les
// dollars et les euros ne s'additionnent pas. Un clic sur une carte filtre la liste sur ce moyen.
import type { Chiffre } from '@/components/ui'

export type Moyen = 'especes' | 'cheque' | 'virement' | 'stripe'
export const MOYENS_AE: Moyen[] = ['especes', 'cheque', 'virement']
export const MOYENS_LLC: Moyen[] = ['especes', 'cheque', 'virement', 'stripe']
const LIBELLES: Record<Moyen, string> = {
  especes: 'Encaissé en espèces',
  cheque: 'Encaissé par chèque',
  virement: 'Encaissé par virement',
  stripe: 'Encaissé par Stripe',
}

export function cartesMoyens(liste: { mode: string; montant: number }[], moyens: Moyen[], ecrire: (n: number) => string, lien: (m: Moyen) => string, actif = ''): Chiffre[] {
  return moyens.map((m) => {
    const siens = liste.filter((p) => p.mode === m)
    const total = Math.round(siens.reduce((t, p) => t + Number(p.montant), 0) * 100) / 100
    return { label: LIBELLES[m], valeur: ecrire(total), note: `${siens.length} encaissement${siens.length > 1 ? 's' : ''}`, href: lien(m), actif: actif === m }
  })
}

// Une période lue dans l'adresse, pour filtrer des encaissements par leur date.
export const dansPeriode = (date: string, p: { depuis: string | null; jusqua: string }) => !p.depuis || (date >= p.depuis && date <= p.jusqua)
