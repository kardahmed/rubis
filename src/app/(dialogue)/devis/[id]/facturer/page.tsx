import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { FormFacturerDevis } from '@/components/FormFacturerDevis'
import { lireDevis } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Facturer un devis' }

export default async function FacturerDevis({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const devis = await lireDevis(id)
  if (!devis) notFound()
  // Ce qui reste à facturer : le devis, moins ce qui est déjà réparti en factures (brouillons compris).
  const reste = devis.total - (devis.montant_facture ?? 0)
  if (devis.statut !== 'accepte' || reste <= 0) redirect(`/devis/${devis.id}`)

  return (
    <FormFacturerDevis
      key={`${devis.id}-${reste}`}
      devis={{ id: devis.id, numero: devis.numero, client_nom: devis.client_nom, total: devis.total, acompte_pct: devis.acompte_pct }}
      // Ce qui s'écrit par défaut sur la ligne unique : le devis et ses prestations.
      ligne={{
        designation: `Prestations selon le devis ${devis.numero}`,
        description: devis.lignes.map((l) => l.designation).filter(Boolean).join(', ').slice(0, 300),
      }}
      reste={reste}
    />
  )
}
