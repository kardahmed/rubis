import type { Metadata } from 'next'
import Link from 'next/link'
import { Entete, Icone, LienBouton } from '@/components/ui'
import { listerAbonnements, listerClients, listerFactures } from '@/lib/donnees'
import { da } from '@/lib/format'
import { jourCourant } from '@/lib/jour'

export const metadata: Metadata = { title: 'Clients' }

export default async function Clients({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const jour = await jourCourant()
  const { q } = await searchParams
  const recherche = (Array.isArray(q) ? q[0] : q) ?? ''
  const [tous, factures, abonnements] = await Promise.all([listerClients(), listerFactures(), listerAbonnements()])
  const mot = recherche.trim().toLowerCase()
  const annee = jour.slice(0, 4)
  // Pour chaque client : facturé dans l'année, reste à payer (toutes années), abonnements par an.
  const clients = (mot ? tous.filter((c) => [c.nom, c.contact, c.adresse].some((t) => t.toLowerCase().includes(mot))) : tous).map((c) => {
    const siennes = factures.filter((f) => f.client_id === c.id)
    return {
      ...c,
      facture: siennes.filter((f) => f.date.startsWith(annee)).reduce((a, f) => a + f.total, 0),
      reste: siennes.reduce((a, f) => a + f.reste, 0),
      abonnements: abonnements.filter((a) => a.client_id === c.id).reduce((a, x) => a + x.prix, 0),
    }
  })
  const somme = (cle: 'facture' | 'reste' | 'abonnements') => clients.reduce((a, c) => a + c[cle], 0)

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
                      <td className={c.facture ? 'num' : 'num sous'}>{da(c.facture)}</td>
                      <td className={c.reste ? 'num' : 'num sous'} style={c.reste ? { fontWeight: 700 } : undefined}>
                        {da(c.reste)}
                      </td>
                      <td className={c.abonnements ? 'num' : 'num sous'}>{c.abonnements ? da(c.abonnements) : 'Aucun'}</td>
                      <td>
                        <Link href={`/clients/${c.id}`} className="ouvrir" aria-label={`Ouvrir la fiche de ${c.nom}`}>
                          <Icone nom="droite" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Total</td>
                    <td />
                    <td className="num">{da(somme('facture'))}</td>
                    <td className="num">{da(somme('reste'))}</td>
                    <td className="num">{da(somme('abonnements'))}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}
    </>
  )
}
