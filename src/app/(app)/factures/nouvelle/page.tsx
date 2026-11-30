import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { EditeurFacture } from '@/components/EditeurFacture'
import { aujourdhui } from '@/lib/calculs'
import { estIdentifiant, lireProfil, listerClients, listerServices } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Nouvelle facture' }

const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''

export default async function NouvelleFacture({
  searchParams,
}: {
  searchParams: Promise<{ devis?: string | string[]; client?: string | string[] }>
}) {
  const params = await searchParams
  // Un devis se facture depuis sa fiche, en une ou plusieurs tranches.
  const devisId = un(params.devis)
  if (estIdentifiant(devisId)) redirect(`/devis/${devisId}/facturer`)
  const client = un(params.client)
  const [clients, services, profil] = await Promise.all([listerClients(), listerServices(), lireProfil()])

  return (
    <EditeurFacture
      key="nouvelle"
      clients={clients}
      services={services}
      defauts={{ delai_jours: profil.delai_jours, mention_tva: profil.mention_tva }}
      jour={aujourdhui()}
      prochainNumero={`${profil.prefixe_facture}${String(profil.prochain_facture).padStart(3, '0')}`}
      clientInitial={estIdentifiant(client) ? client : undefined}
    />
  )
}
