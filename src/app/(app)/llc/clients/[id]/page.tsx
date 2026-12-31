import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Entete, LienBouton } from '@/components/ui'
import { lireClientLlc } from '@/lib/donnees-llc'
import { nomDevise, nomPaiement } from '@/lib/llc'

export const metadata: Metadata = { title: 'Fiche client de la LLC' }

const Ligne = ({ label, valeur }: { label: string; valeur: string }) => (
  <div>
    <dt>{label}</dt>
    <dd>{valeur || <span className="sous">Non renseigné</span>}</dd>
  </div>
)
const pct = (n: number) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %`

// La fiche d'un client de la LLC (30/12/2026) : ses informations, sa marge et ses frais de transaction (vus par Ahmad seul).
export default async function FicheClientLlc({ params }: { params: Promise<{ id: string }> }) {
  const client = await lireClientLlc((await params).id)
  if (!client) notFound()
  return (
    <>
      <Entete
        retour={{ href: '/llc/clients', label: 'Clients de la LLC' }}
        titre={client.nom}
        sous={[client.pays, client.email].filter(Boolean).join(', ') || undefined}
        actions={
          <LienBouton href={`/llc/clients/${client.id}/modifier`} icone="crayon">
            Modifier
          </LienBouton>
        }
      />
      <section className="pile">
        <h2>Informations</h2>
        <dl className="coordonnees">
          <Ligne label="Nom" valeur={client.nom} />
          <Ligne label="Pays" valeur={client.pays} />
          <Ligne label="Adresse" valeur={client.adresse} />
          <Ligne label="E-mail pour les factures" valeur={client.email} />
          <Ligne label="Numéro fiscal ou de TVA" valeur={client.numero_fiscal} />
          <Ligne label="Devise" valeur={nomDevise(client.devise)} />
          <Ligne label="Payé par" valeur={nomPaiement(client.paiement)} />
          <Ligne label="Marge" valeur={pct(client.marge_pct)} />
          <Ligne label="Frais de transaction" valeur={pct(client.frais_pct)} />
        </dl>
      </section>
    </>
  )
}
