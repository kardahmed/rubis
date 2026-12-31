import type { Metadata } from 'next'
import Link from 'next/link'
import { Entete, Icone, LienBouton } from '@/components/ui'
import { listerClientsLlc } from '@/lib/donnees-llc'
import { nomDevise, nomPaiement } from '@/lib/llc'

export const metadata: Metadata = { title: 'Clients de la LLC' }

// Les clients de la LLC (partie 3, maquette du 05/12/2026) : hors d'Algérie, payés en dollars ou en euros.
export default async function ClientsLlc() {
  // Un client parti dans l'auto-entreprise (31/12/2026) n'est plus dans la liste ; sa fiche reste, pour ses factures émises.
  const clients = (await listerClientsLlc()).filter((c) => !c.en_ae)
  return (
    <>
      <Entete
        titre="Clients de la LLC"
        sous={clients.length ? `${clients.length} client${clients.length > 1 ? 's' : ''}, payé${clients.length > 1 ? 's' : ''} en dollars ou en euros.` : 'Tes clients hors d’Algérie, payés en dollars ou en euros.'}
        actions={
          <LienBouton href="/llc/clients/nouveau" genre="principal" icone="plus">
            Nouveau client
          </LienBouton>
        }
      />
      {clients.length === 0 ? (
        <div className="bloc vide">
          <p>Ajoute ton premier client de la LLC pour préparer ses factures.</p>
          <LienBouton href="/llc/clients/nouveau" icone="plus">
            Nouveau client
          </LienBouton>
        </div>
      ) : (
        <div className="tableau bloc">
          <table style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th scope="col">Client</th>
                <th scope="col">Pays</th>
                <th scope="col">Devise</th>
                <th scope="col">Payé par</th>
                <th scope="col">E-mail</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/llc/clients/${c.id}`} className="fort" style={{ color: 'inherit' }}>
                      {c.nom}
                    </Link>
                  </td>
                  <td>{c.pays || <span className="sous">—</span>}</td>
                  <td>{nomDevise(c.devise)}</td>
                  <td>{nomPaiement(c.paiement) || <span className="sous">—</span>}</td>
                  <td>{c.email || <span className="sous">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Les clients de la LLC sont à part : ils ne se mélangent pas avec ceux de l’auto-entreprise.</span>
      </p>
    </>
  )
}
