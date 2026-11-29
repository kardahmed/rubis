import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { EditeurFacture } from '@/components/EditeurFacture'
import { aujourdhui } from '@/lib/calculs'
import { estIdentifiant, lireDevis, lireProfil, listerClients, listerServices } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Nouvelle facture' }

const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''

export default async function NouvelleFacture({
  searchParams,
}: {
  searchParams: Promise<{ devis?: string | string[]; client?: string | string[] }>
}) {
  const params = await searchParams
  const devisId = un(params.devis)
  const client = un(params.client)
  const [clients, services, profil, devis] = await Promise.all([
    listerClients(),
    listerServices(),
    lireProfil(),
    devisId ? lireDevis(devisId) : Promise.resolve(null),
  ])
  if (devisId && !devis) notFound()
  // Un devis déjà facturé renvoie vers sa facture ; un devis non accepté, vers le devis.
  if (devis?.facture_id) redirect(`/factures/${devis.facture_id}`)
  if (devis && devis.statut !== 'accepte') redirect(`/devis/${devis.id}`)

  return (
    <EditeurFacture
      key={devis?.id ?? 'libre'}
      clients={clients}
      services={services}
      defauts={{ delai_jours: profil.delai_jours, mention_tva: profil.mention_tva }}
      jour={aujourdhui()}
      devis={devis ?? undefined}
      clientInitial={estIdentifiant(client) ? client : undefined}
    />
  )
}
