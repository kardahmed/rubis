import type { Metadata } from 'next'
import Link from 'next/link'
import { Entete, Icone, LienBouton } from '@/components/ui'
import { listerServices } from '@/lib/donnees'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Services' }

export default async function Services({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams
  const recherche = (Array.isArray(q) ? q[0] : q) ?? ''
  const tous = await listerServices()
  const mot = recherche.trim().toLowerCase()
  const services = mot
    ? tous.filter((s) => [s.nom, s.description].some((t) => t.toLowerCase().includes(mot)))
    : tous

  return (
    <>
      <Entete
        titre="Services"
        sous="Le catalogue utilisé pour composer les devis. Les éléments annuels suivent le service sur le devis."
        actions={
          <LienBouton href="/services/nouveau" genre="principal" icone="plus">
            Nouveau service
          </LienBouton>
        }
      />
      {tous.length === 0 ? (
        <div className="bloc vide">
          <p>Ajoute ton premier service, avec ses éléments annuels s’il en a (hébergement, boîtes e-mail…).</p>
          <LienBouton href="/services/nouveau" icone="plus">
            Nouveau service
          </LienBouton>
        </div>
      ) : (
        <>
          <form className="ligne" role="search">
            <div className="recherche controle">
              <Icone nom="recherche" />
              <input type="search" name="q" defaultValue={recherche} aria-label="Rechercher un service" placeholder="Rechercher un service" />
            </div>
          </form>
          {services.length === 0 ? (
            <p className="sous">Aucun service ne correspond à « {recherche} ».</p>
          ) : (
            <div className="tableau bloc">
              <table style={{ minWidth: 880 }}>
                <thead>
                  <tr>
                    <th scope="col">Service</th>
                    <th scope="col" className="num">
                      Prix
                    </th>
                    <th scope="col">Facturation</th>
                    <th scope="col">Éléments annuels</th>
                    <th scope="col" className="num">
                      Total par an
                    </th>
                    <th scope="col" aria-label="Ouvrir le service" style={{ width: 56 }} />
                  </tr>
                </thead>
                <tbody>
                  {services.map((s) => {
                    const total = s.service_elements.reduce((a, e) => a + e.prix_an, 0)
                    return (
                      <tr key={s.id}>
                        <td>
                          <Link href={`/services/${s.id}`} className="deux-lignes">
                            <span className="fort">{s.nom}</span>
                            {s.description && <span className="petit">{s.description}</span>}
                          </Link>
                        </td>
                        <td className="num">{da(s.prix)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{s.facturation === 'mois' ? 'Par mois' : 'Forfait'}</td>
                        <td>
                          {s.service_elements.length ? (
                            <div className="puces">
                              {s.service_elements.map((e) => (
                                <span key={e.id ?? e.nom} className="puce">
                                  {e.nom}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="sous">Aucun</span>
                          )}
                        </td>
                        <td className="num">{total ? da(total) : <span className="sous">Aucun</span>}</td>
                        <td>
                          <Link href={`/services/${s.id}`} className="ouvrir" aria-label={`Ouvrir ${s.nom}`}>
                            <Icone nom="droite" />
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  )
}
