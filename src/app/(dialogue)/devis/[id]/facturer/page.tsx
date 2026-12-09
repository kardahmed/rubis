import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { FormFacturerDevis } from '@/components/FormFacturerDevis'
import { ajouterJours, aujourdhui } from '@/lib/calculs'
import { lireDevis, lireProfil, reperesValidation, societesDuGroupe } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Facturer un devis' }

export default async function FacturerDevis({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [devis, profil] = await Promise.all([lireDevis(id), lireProfil()])
  if (!devis) notFound()
  // Ce qui reste à facturer : le devis, moins ce qui est déjà facturé.
  const reste = devis.total - (devis.montant_facture ?? 0)
  if (devis.statut !== 'accepte' || reste <= 0) redirect(`/devis/${devis.id}`)
  const [societes, reperes] = await Promise.all([societesDuGroupe(devis.client_id), reperesValidation(profil)])
  const client = societes[0]
  const jour = aujourdhui()

  return (
    <FormFacturerDevis
      key={`${devis.id}-${reste}`}
      devis={{ id: devis.id, numero: devis.numero, client_id: devis.client_id, client_nom: devis.client_nom, total: devis.total }}
      reste={reste}
      activites={profil.activites}
      societes={societes}
      emetteur={profil.nom}
      reperes={reperes}
      prochainNumero={`${profil.prefixe_facture}${String(profil.prochain_facture).padStart(3, '0')}`}
      defauts={{ date: jour, echeance: ajouterJours(jour, profil.delai_jours), mode: client?.mode_paiement ?? 'virement' }}
    />
  )
}
