import type { Metadata } from 'next'
import Link from 'next/link'
import { FiltreBesoin } from '@/components/DemandesSite'
import { PastilleDemandeSite } from '@/components/pastilles'
import { Entete, Icone } from '@/components/ui'
import { ETATS_DEMANDE, listerDemandesSite, quandFr } from '@/lib/demandes-site'

export const metadata: Metadata = { title: 'Demandes du site' }

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

// Les demandes reçues depuis les formulaires d'ahmatkard.com : la liste défile dans son cadre, une demande s'ouvre par-dessus.
export default async function DemandesSite({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const [etat, besoin, q] = [un(params.etat), un(params.besoin), un(params.q).trim()]
  const toutes = await listerDemandesSite()
  const mot = q.toLowerCase()
  const trouvees = toutes.filter(
    (d) => (!besoin || d.besoin === besoin) && (!mot || [d.nom, d.societe, d.email, d.telephone].some((t) => t.toLowerCase().includes(mot))),
  )
  const liste = trouvees.filter((d) => !etat || d.etat === etat)
  const nouvelles = toutes.filter((d) => d.etat === 'nouvelle').length
  const besoins = [...new Set(toutes.map((d) => d.besoin).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'))
  const lien = (e: string) => {
    const suite = new URLSearchParams({ ...(e ? { etat: e } : {}), ...(besoin ? { besoin } : {}), ...(q ? { q } : {}) })
    return `/demandes-site${suite.size ? `?${suite}` : ''}`
  }

  return (
    <>
      <Entete
        titre="Demandes du site"
        sous={nouvelles ? `${nouvelles} ${nouvelles > 1 ? 'nouvelles demandes reçues' : 'nouvelle demande reçue'} depuis ahmatkard.com.` : 'Aucune nouvelle demande.'}
      />
      <nav className="onglets controle onglets-demandes" aria-label="Statut">
        {[{ valeur: '', onglet: 'Toutes' }, ...ETATS_DEMANDE].map((e) => (
          <Link key={e.valeur} href={lien(e.valeur)} aria-current={etat === e.valeur ? 'true' : undefined}>
            {e.onglet} <span>{trouvees.filter((d) => !e.valeur || d.etat === e.valeur).length}</span>
          </Link>
        ))}
      </nav>
      <div className="ligne" style={{ gap: 12, flexWrap: 'wrap' }}>
        <form action="/demandes-site" role="search" className="recherche controle">
          <Icone nom="recherche" />
          {etat && <input type="hidden" name="etat" value={etat} />}
          {besoin && <input type="hidden" name="besoin" value={besoin} />}
          <input key={q} type="search" name="q" defaultValue={q} aria-label="Rechercher une demande" placeholder="Rechercher un nom, une société, un e-mail" />
        </form>
        <FiltreBesoin besoin={besoin} besoins={besoins} etat={etat} q={q} />
      </div>
      {liste.length === 0 ? (
        <p className="sous">Aucune demande ici.</p>
      ) : (
        <>
          <div className="tableau bloc demandes-table">
            <table style={{ minWidth: 860 }}>
              <thead>
                <tr>
                  <th scope="col">Personne</th>
                  <th scope="col">Besoin</th>
                  <th scope="col">Message</th>
                  <th scope="col">Reçue le</th>
                  <th scope="col">Statut</th>
                  <th scope="col" aria-label="Ouvrir la demande" style={{ width: 56 }} />
                </tr>
              </thead>
              <tbody>
                {liste.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <Link href={`/demandes-site/${d.id}`} className="deux-lignes">
                        <span className="fort">{d.nom}</span>
                        {d.societe && <span className="petit">{d.societe}</span>}
                      </Link>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{d.besoin}</td>
                    <td className="sous demande-extrait">{d.message}</td>
                    <td className="sous" style={{ whiteSpace: 'nowrap' }}>{quandFr(d.created_at)}</td>
                    <td>
                      <PastilleDemandeSite etat={d.etat} />
                    </td>
                    <td>
                      <Link href={`/demandes-site/${d.id}`} className="ouvrir" aria-label={`Ouvrir la demande de ${d.nom}`}>
                        <Icone nom="droite" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bloc demandes-tel">
            {liste.map((d) => (
              <Link key={d.id} href={`/demandes-site/${d.id}`}>
                <span className="demande-haut">
                  <span className="fort">{d.nom}</span>
                  <PastilleDemandeSite etat={d.etat} />
                </span>
                <span className="petit">{[d.besoin, quandFr(d.created_at)].filter(Boolean).join(' · ')}</span>
              </Link>
            ))}
          </div>
        </>
      )}
    </>
  )
}
