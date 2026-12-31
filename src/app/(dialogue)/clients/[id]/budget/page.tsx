import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormBudget } from '@/components/FormBudget'
import { lireClient, lireProfil, listerCombinaisons, listerFacturesAvance } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Budget Ads' }

// Nouveau budget Ads d'un client : un bon de commande, ou un budget payé d'avance, selon son mode « Budget Ads ».
// Depuis « Attribuer en lot » : ?numero=202523409 (le numéro lu dans le nom des campagnes) et ?retour=… pour y revenir.
// Depuis l'alerte « Budget ads à ouvrir » (30/12/2026) : ?facture=…&budget=…&commission=…, lus dans le devis.
export default async function NouveauBudget({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams?: Promise<{ numero?: string | string[]; retour?: string | string[]; facture?: string | string[]; budget?: string | string[]; commission?: string | string[] }>
}) {
  const { id } = await params
  const sp = (await searchParams) ?? {}
  const montant = typeof sp.budget === 'string' && /^\d{1,10}$/.test(sp.budget) ? Number(sp.budget) : 0
  const pct = typeof sp.commission === 'string' && /^\d{1,3}(\.\d{1,2})?$/.test(sp.commission) ? Number(sp.commission) : null
  const prerempli = typeof sp.facture === 'string' && /^[0-9a-f-]{36}$/i.test(sp.facture) && montant > 0 ? { facture: sp.facture, budget: montant, commission: pct !== null && pct <= 100 ? pct : null } : undefined
  const numero = typeof sp.numero === 'string' && /^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,39}$/.test(sp.numero) ? sp.numero : ''
  const retour = typeof sp.retour === 'string' ? sp.retour : ''
  const [client, profil, combinaisons, factures] = await Promise.all([lireClient(id), lireProfil(), listerCombinaisons(), listerFacturesAvance(id)])
  // Un client qui paie la pub sur son propre compte n'a pas de budget vendu.
  if (!client || client.budget_ads === 'compte_client') notFound()
  return (
    <FormBudget
      client={{ id: client.id, nom: client.nom, budget_ads: client.budget_ads }}
      factures={client.budget_ads === 'avance' ? factures : []}
      combinaisons={combinaisons}
      defauts={{ taux: profil.taux_dollar, transaction: profil.frais_transaction }}
      numero={client.budget_ads === 'bc' ? numero : ''}
      retour={retour}
      prerempli={client.budget_ads === 'avance' ? prerempli : undefined}
    />
  )
}
