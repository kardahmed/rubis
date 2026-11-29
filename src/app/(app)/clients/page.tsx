import type { Metadata } from 'next'
import Link from 'next/link'
import { Entete, Icone, LienBouton } from '@/components/ui'
import { listerClients } from '@/lib/donnees'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Clients' }

export default async function Clients({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams
  const recherche = (Array.isArray(q) ? q[0] : q) ?? ''
  const tous = await listerClients()
  const mot = recherche.trim().toLowerCase()
  const clients = mot
    ? tous.filter((c) => [c.nom, c.contact, c.adresse].some((t) => t.toLowerCase().includes(mot)))
    : tous
  const annee = new Date().getFullYear()

  return (
    <>
      <Entete
        titre="Clients"
        sous={tous.length ? `${tous.length} client${tous.length > 1 ? 's' : ''}` : 'Aucun client pour l’instant'}
        actions={
          <LienBouton href="/clients/nouveau" genre="principal" icone="plus">
            Nouveau client
          </LienBouton>
        }
      />
      {tous.length === 0 ? (
        <div className="bloc vide">
          <p>Ajoute ton premier client pour préparer ses devis et ses factures.</p>
          <LienBouton href="/clients/nouveau" icone="plus">
            Nouveau client
          </LienBouton>
        </div>
      ) : (
        <>
          <form className="ligne" role="search">
            <div className="recherche controle">
              <Icone nom="recherche" />
              <input type="search" name="q" defaultValue={recherche} aria-label="Rechercher un client" placeholder="Rechercher un client" />
            </div>
          </form>
          {clients.length === 0 ? (
            <p className="sous">Aucun client ne correspond à « {recherche} ».</p>
          ) : (
            <div className="tableau bloc">
              <table style={{ minWidth: 760 }}>
                <thead>
                  <tr>
                    <th scope="col">Client</th>
                    <th scope="col">Contact</th>
                    <th scope="col" className="num">
                      Facturé en {annee}
                    </th>
                    <th scope="col" className="num">
                      Reste à payer
                    </th>
                    <th scope="col" className="num">
                      Abonnements par an
                    </th>
                    <th scope="col" aria-label="Ouvrir la fiche" style={{ width: 56 }} />
                  </tr>
                </thead>
                <tbody>
                  {clients.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/clients/${c.id}`} className="deux-lignes">
                          <span className="fort">{c.nom}</span>
                          {c.adresse && <span className="petit">{c.adresse}</span>}
                        </Link>
                      </td>
                      <td>{c.contact || <span className="sous">Non renseigné</span>}</td>
                      {/* Les montants arrivent avec les factures (lot 3) et les abonnements (lot 4). */}
                      <td className="num sous">{da(0)}</td>
                      <td className="num sous">{da(0)}</td>
                      <td className="num sous">Aucun</td>
                      <td>
                        <Link href={`/clients/${c.id}`} className="ouvrir" aria-label={`Ouvrir la fiche de ${c.nom}`}>
                          <Icone nom="droite" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  )
}
