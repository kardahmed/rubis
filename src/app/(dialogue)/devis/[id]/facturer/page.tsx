import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { FormFacturerDevis } from '@/components/FormFacturerDevis'
import { ajouterJours, aujourdhui } from '@/lib/calculs'
import { parActivite } from '@/lib/codes-services'
import { lireDevis, lireProfil, listerServices, reperesValidation, societesDuGroupe } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Facturer un devis' }

export default async function FacturerDevis({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [devis, profil] = await Promise.all([lireDevis(id), lireProfil()])
  if (!devis) notFound()
  // Ce qui reste à facturer : le devis, moins ce qui est déjà facturé.
  const reste = devis.total - (devis.montant_facture ?? 0)
  if (devis.statut !== 'accepte' || reste <= 0) redirect(`/devis/${devis.id}`)
  const [societes, reperes, services] = await Promise.all([societesDuGroupe(devis.client_id), reperesValidation(profil), listerServices()])
  // Les activités remplies depuis les codes des services du devis (maquette validée le 10/12/2026).
  const codes = new Map(services.map((s) => [s.id, s.code]))
  const repartition = parActivite(devis.lignes.map((l) => ({ code: (l.service_id && codes.get(l.service_id)) || '', montant: l.net })), profil.activites)
  const parts = repartition.has('') ? undefined : profil.activites.map((a) => repartition.get(a.code) ?? 0)
  const client = societes[0]
  const jour = aujourdhui()

  return (
    <FormFacturerDevis
      key={`${devis.id}-${reste}`}
      devis={{ id: devis.id, numero: devis.numero, client_id: devis.client_id, client_nom: devis.client_nom, total: devis.total }}
      reste={reste}
      activites={profil.activites}
      parts={parts}
      societes={societes}
      emetteur={profil.nom}
      reperes={reperes}
      prochainNumero={`${profil.prefixe_facture}${String(profil.prochain_facture).padStart(3, '0')}`}
      defauts={{ date: jour, echeance: ajouterJours(jour, profil.delai_jours), mode: client?.mode_paiement ?? 'virement' }}
    />
  )
}
