import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FormIndicateursClient } from '@/components/FormIndicateursClient'
import { lireCaches } from '@/lib/colonnes-client'
import { lireClient } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Indicateurs dans son espace' }

// Ce qu'un client a le droit de voir dans le tableau de ses campagnes (maquette validée le 17/12/2026).
// Au départ tout est coché : je décoche ce que je ne veux pas lui montrer.
export default async function IndicateursClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const client = await lireClient(id)
  // Un client d'agence suit les réglages de son agence : ils se règlent sur la fiche de l'agence.
  if (!client || client.agence_id) notFound()
  return (
    <>
      <div className="deux-lignes">
        <h1>Indicateurs dans son espace</h1>
        <p className="sous">{client.nom}. Coche ce que ce client a le droit de voir.</p>
      </div>
      <FormIndicateursClient id={client.id} caches={lireCaches(client.indicateurs_caches)} />
    </>
  )
}
