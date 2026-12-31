import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormTransfertFacture } from '@/components/FormTransfertFacture'
import { lireClient, lireFacture, lireProfil } from '@/lib/donnees'
import { lireClientLlc, listerComptesLlc } from '@/lib/donnees-llc'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Transférer la facture vers la LLC' }

export default async function TransfererFactureVersLlc({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [facture, profil] = await Promise.all([lireFacture(id), lireProfil()])
  if (!facture || facture.statut !== 'validee') notFound()
  const client = await lireClient(facture.client_id)
  if (!client?.en_llc) notFound()
  const [clientLlc, comptes] = await Promise.all([lireClientLlc(client.en_llc), listerComptesLlc()])
  const devise = clientLlc?.devise ?? 'USD'
  const encaisse = facture.paiements.filter((p) => p.cheque_statut !== 'rejete')
  const etapes = [
    `Un avoir de ${da(facture.total)} annule la facture ${facture.numero} ici : elle ne compte plus dans ton chiffre d’affaires.`,
    `Une nouvelle facture de la LLC la remplace, en ${devise === 'EUR' ? 'euros' : 'dollars'}, avec le prochain numéro de la LLC.`,
    encaisse.length ? `${encaisse.length > 1 ? `Ses ${encaisse.length} encaissements la suivent` : 'Son encaissement la suit'}, convertis au même taux.` : 'Elle n’a pas d’encaissement.',
  ]
  return (
    <FormTransfertFacture
      sens="vers_llc"
      id={facture.id}
      numero={facture.numero ?? ''}
      etapes={etapes}
      unite={devise === 'EUR' ? '€' : '$'}
      tauxDefaut={devise === 'USD' ? profil.taux_dollar : null}
      comptes={comptes.filter((c) => c.devise === devise).map((c) => ({ id: c.id, nom: c.nom }))}
      encaissements={encaisse.length > 0}
      retour={`/factures/${facture.id}`}
    />
  )
}
