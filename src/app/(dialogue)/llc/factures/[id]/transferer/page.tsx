import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormTransfertFacture } from '@/components/FormTransfertFacture'
import { lireProfil } from '@/lib/donnees'
import { lireClientLlc, lireFactureLlc } from '@/lib/donnees-llc'
import { listerComptes } from '@/lib/donnees-tresorerie'
import { montantLlc, totalAPayer } from '@/lib/llc'

export const metadata: Metadata = { title: 'Transférer la facture vers l’auto-entreprise' }

export default async function TransfererFactureVersAe({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [facture, profil] = await Promise.all([lireFactureLlc(id), lireProfil()])
  if (!facture || facture.statut !== 'validee') notFound()
  const client = await lireClientLlc(facture.client_id)
  if (!client?.en_ae) notFound()
  const comptes = await listerComptes()
  const etapes = [
    `Un avoir de la LLC de ${montantLlc(totalAPayer(facture), facture.devise)} annule la facture ${facture.numero} ici.`,
    'Une nouvelle facture de l’auto-entreprise la remplace, en dinars, avec ton prochain numéro de facture.',
    facture.paiements.length
      ? `${facture.paiements.length > 1 ? `Ses ${facture.paiements.length} encaissements la suivent` : 'Son encaissement la suit'}, convertis au même taux.`
      : 'Elle n’a pas d’encaissement.',
  ]
  return (
    <FormTransfertFacture
      sens="vers_ae"
      id={facture.id}
      numero={facture.numero ?? ''}
      etapes={etapes}
      unite={facture.devise === 'EUR' ? '€' : '$'}
      tauxDefaut={facture.devise === 'USD' ? profil.taux_dollar : null}
      comptes={comptes.filter((c) => c.devise === 'DZD').map((c) => ({ id: c.id, nom: c.nom }))}
      encaissements={facture.paiements.length > 0}
      retour={`/llc/factures/${facture.id}`}
    />
  )
}
