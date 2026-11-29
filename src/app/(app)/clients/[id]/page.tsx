import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Entete, LienBouton } from '@/components/ui'
import { lireClient } from '@/lib/donnees'

export const metadata: Metadata = { title: 'Fiche client' }

const Ligne = ({ label, valeur }: { label: string; valeur: string }) => (
  <div>
    <dt>{label}</dt>
    <dd>{valeur || <span className="sous">Non renseigné</span>}</dd>
  </div>
)

export default async function FicheClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const client = await lireClient(id)
  if (!client) notFound()

  return (
    <>
      <Entete
        retour={{ href: '/clients', label: 'Clients' }}
        titre={client.nom}
        sous={[client.contact, client.adresse].filter(Boolean).join(', ') || undefined}
        actions={
          <>
            <LienBouton href={`/devis/nouveau?client=${client.id}`} genre="principal" icone="plus">
              Nouveau devis
            </LienBouton>
            <LienBouton href={`/clients/${client.id}/modifier`} icone="crayon">
              Modifier
            </LienBouton>
          </>
        }
      />
      {/* Les chiffres clés, les factures, les devis et les abonnements du client arrivent avec les lots 2 à 4. */}
      <section className="pile">
        <h2>Coordonnées</h2>
        <dl className="coordonnees">
          <Ligne label={client.type === 'pro' ? 'Raison sociale' : 'Nom'} valeur={client.nom} />
          <Ligne label="NIF" valeur={client.nif} />
          <Ligne label="Contact" valeur={client.contact} />
          <Ligne label="Adresse" valeur={client.adresse} />
          <Ligne label="Téléphone" valeur={client.telephone} />
          <Ligne label="E-mail" valeur={client.email} />
        </dl>
      </section>
    </>
  )
}
