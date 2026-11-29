import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormJustificatif } from '@/components/FormJustificatif'
import { dateFr } from '@/lib/calculs'
import { lirePaiement } from '@/lib/donnees'
import { da } from '@/lib/format'
import { MODES, PREUVES, SCANNER } from '@/lib/modes'

export const metadata: Metadata = { title: 'Joindre un justificatif' }

export default async function JustificatifPaiement({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ retour?: string }>
}) {
  const [{ id }, { retour }] = await Promise.all([params, searchParams])
  const paiement = await lirePaiement(id)
  if (!paiement) notFound()
  const versFiscalite = retour === 'fiscalite'

  return (
    <FormJustificatif
      key={`${paiement.id}-${paiement.justificatif}`}
      paiement={{
        id: paiement.id,
        resume: `Facture ${paiement.facture_numero}, ${paiement.client_nom}. ${MODES[paiement.mode]} de ${da(paiement.montant)} du ${dateFr(paiement.date)}.`,
        deja: Boolean(paiement.justificatif),
      }}
      preuve={PREUVES[paiement.mode]}
      bouton={SCANNER[paiement.mode]}
      retour={versFiscalite ? { href: '/fiscalite', cle: 'fiscalite' } : { href: `/factures/${paiement.facture_id}`, cle: 'facture' }}
    />
  )
}
