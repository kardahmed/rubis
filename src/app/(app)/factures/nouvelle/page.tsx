import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { EditeurFacture } from '@/components/EditeurFacture'
import { aujourdhui } from '@/lib/calculs'
import { estIdentifiant, lireDerniersPrix, lireProfil, listerClients, listerServices, reperesFactures } from '@/lib/donnees'
import { listerProjets } from '@/lib/donnees-projets'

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
  const [clients, services, profil, factures, projets, derniersPrix] = await Promise.all([
    listerClients(),
    listerServices(),
    lireProfil(),
    reperesFactures(),
    listerProjets(),
    lireDerniersPrix(),
  ])
  const { nom, nif, nin, carte_numero, adresse, rib } = profil

  return (
    <EditeurFacture
      key="nouvelle"
      clients={clients}
      services={services}
      derniersPrix={derniersPrix}
      defauts={{ delai_jours: profil.delai_jours, mention_tva: profil.mention_tva }}
      jour={aujourdhui()}
      prochainNumero={`${profil.prefixe_facture}${String(profil.prochain_facture).padStart(3, '0')}`}
      reperes={{ profil: { nom, nif, nin, carte_numero, adresse, rib }, plafond: profil.plafond, ...factures }}
      clientInitial={estIdentifiant(client) ? client : undefined}
      projets={projets}
    />
  )
}
