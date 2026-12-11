import type { Metadata } from 'next'
import Link from 'next/link'
import { Entete, Icone, LienBouton } from '@/components/ui'
import { activiteDuCode } from '@/lib/codes-services'
import { lireProfil, listerServices } from '@/lib/donnees'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Services' }

export default async function Services({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams
  const recherche = (Array.isArray(q) ? q[0] : q) ?? ''
  const [tous, profil] = await Promise.all([listerServices(), lireProfil()])
  const mot = recherche.trim().toLowerCase()
  const services = mot
    ? tous.filter((s) => [s.nom, s.description, s.code].some((t) => t.toLowerCase().includes(mot)))
    : tous

  // Rangés par activité, dans l'ordre de la carte ; un service sans activité connue va à la fin.
  const groupes = [
    ...profil.activites.map((a) => ({ code: a.code, nom: a.nom, liste: services.filter((s) => activiteDuCode(s.code) === a.code) })),
    { code: '', nom: 'Sans activité', liste: services.filter((s) => !profil.activites.some((a) => a.code === activiteDuCode(s.code))) },
  ].filter((g) => g.liste.length)

  return (
    <>
      <Entete
        titre="Services"
        sous="Le catalogue des devis, rangé par activité. Le code dit à quelle activité la ligne va sur la facture."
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
              <input type="search" name="q" defaultValue={recherche} aria-label="Rechercher un service" placeholder="Chercher un service ou un code" />
            </div>
          </form>
          {services.length === 0 ? (
            <p className="sous">Aucun service ne correspond à « {recherche} ».</p>
          ) : (
            groupes.map((g) => (
              <section key={g.code || 'sans'} className="pile carte" style={{ gap: 10 }}>
                <div className="ligne" style={{ gap: 12, alignItems: 'baseline' }}>
                  {g.code && <span className="fort" style={{ color: 'var(--rouge-profond)', fontVariantNumeric: 'tabular-nums' }}>{g.code}</span>}
                  <h2 style={{ margin: 0 }}>{g.nom}</h2>
                  <span className="petit">
                    {g.liste.length} service{g.liste.length > 1 ? 's' : ''}
                  </span>
                </div>
                <div className="tableau">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col" style={{ width: 130 }}>Code</th>
                        <th scope="col">Service</th>
                        <th scope="col" className="num">Prix</th>
                        <th scope="col" aria-label="Ouvrir le service" style={{ width: 56 }} />
                      </tr>
                    </thead>
                    <tbody>
                      {g.liste.map((s) => (
                        <tr key={s.id}>
                          <td className="sous" style={{ fontVariantNumeric: 'tabular-nums' }}>{s.code || '—'}</td>
                          <td>
                            <Link href={`/services/${s.id}`} className="deux-lignes">
                              <span className="fort">{s.nom}</span>
                              {s.description && <span className="petit">{s.description}</span>}
                            </Link>
                          </td>
                          <td className="num">{s.prix ? `${da(s.prix)}${s.facturation === 'mois' ? ' / mois' : ''}` : <span className="sous">À fixer</span>}</td>
                          <td>
                            <Link href={`/services/${s.id}`} className="ouvrir" aria-label={`Ouvrir ${s.nom}`}>
                              <Icone nom="droite" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))
          )}
        </>
      )}
    </>
  )
}
