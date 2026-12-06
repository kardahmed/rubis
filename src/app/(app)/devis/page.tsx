import type { Metadata } from 'next'
import Link from 'next/link'
import { PastilleDevis } from '@/components/pastilles'
import { Entete, Icone, LienBouton, classeBouton } from '@/components/ui'
import { dateFr } from '@/lib/calculs'
import { listerDevis } from '@/lib/donnees'
import { da } from '@/lib/format'
import type { StatutDevis } from '@/lib/types'

export const metadata: Metadata = { title: 'Devis' }

const ETATS: [string, string, StatutDevis | null][] = [
  ['', 'Tous', null],
  ['brouillon', 'Brouillons', 'brouillon'],
  ['envoye', 'Envoyés', 'envoye'],
  ['negociation', 'En négociation', 'negociation'],
  ['accepte', 'Acceptés', 'accepte'],
  ['refuse', 'Refusés', 'refuse'],
]
const PAGE = 20
const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''

export default async function ListeDevis({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; etat?: string | string[]; tout?: string | string[] }>
}) {
  const params = await searchParams
  const recherche = un(params.q)
  const etat = un(params.etat)
  const tout = un(params.tout) === '1'
  const tous = await listerDevis()

  const mot = recherche.trim().toLowerCase()
  const filtres = tous
    .filter((d) => !etat || d.statut === etat)
    .filter((d) => !mot || d.numero.toLowerCase().includes(mot) || d.client_nom.toLowerCase().includes(mot))
  const affiches = tout ? filtres : filtres.slice(0, PAGE)
  const annee = new Date().getFullYear()
  const cetteAnnee = tous.filter((d) => d.date.startsWith(String(annee))).length
  const lien = (e: string, extra = '') => {
    const p = new URLSearchParams()
    if (e) p.set('etat', e)
    if (recherche) p.set('q', recherche)
    const s = p.toString() + extra
    return s ? `/devis?${s}` : '/devis'
  }

  return (
    <>
      <Entete
        titre="Devis"
        sous={tous.length ? `${cetteAnnee} devis en ${annee}` : 'Aucun devis pour l’instant'}
        actions={
          <LienBouton href="/devis/nouveau" genre="principal" icone="plus">
            Nouveau devis
          </LienBouton>
        }
      />
      {tous.length === 0 ? (
        <div className="bloc vide">
          <p>Prépare ton premier devis à partir de ton catalogue de services.</p>
          <LienBouton href="/devis/nouveau" icone="plus">
            Nouveau devis
          </LienBouton>
        </div>
      ) : (
        <>
          <div className="ligne entre">
            <nav className="onglets controle" aria-label="Filtrer par état">
              {ETATS.map(([cle, label, statut]) => (
                <Link key={cle} href={lien(cle)} aria-current={etat === cle ? 'true' : undefined}>
                  {label}
                  <span>{statut ? tous.filter((d) => d.statut === statut).length : tous.length}</span>
                </Link>
              ))}
            </nav>
            <form className="ligne" role="search" style={{ flex: '1 1 280px', justifyContent: 'flex-end' }}>
              {etat && <input type="hidden" name="etat" value={etat} />}
              <div className="recherche controle">
                <Icone nom="recherche" />
                <input type="search" name="q" defaultValue={recherche} aria-label="Rechercher un devis ou un client" placeholder="Rechercher un devis ou un client" />
              </div>
            </form>
          </div>
          {filtres.length === 0 ? (
            <p className="sous">Aucun devis ne correspond.</p>
          ) : (
            <div className="tableau bloc">
              <table style={{ minWidth: 820 }}>
                <thead>
                  <tr>
                    <th scope="col">N°</th>
                    <th scope="col">Client</th>
                    <th scope="col">Date</th>
                    <th scope="col" className="num">
                      Montant
                    </th>
                    <th scope="col">État</th>
                    <th scope="col">Facture</th>
                  </tr>
                </thead>
                <tbody>
                  {affiches.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <Link href={`/devis/${d.id}`} className="numero">
                          {d.numero}
                        </Link>
                      </td>
                      <td className="fort">{d.client_nom}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{dateFr(d.date)}</td>
                      <td className="num">{da(d.total)}</td>
                      <td>
                        <PastilleDevis statut={d.statut} />
                      </td>
                      <td>
                        {(d.nb_factures ?? 0) > 1 ? (
                          <Link href={`/devis/${d.id}`} className="numero">
                            {d.nb_validees ?? 0} sur {d.nb_factures} validées
                          </Link>
                        ) : d.facture_id ? (
                          <Link href={`/factures/${d.facture_id}`} className="numero">
                            {d.facture_numero ?? 'Brouillon'}
                          </Link>
                        ) : d.statut === 'accepte' ? (
                          <Link href={`/devis/${d.id}/facturer`} className={classeBouton('action', 'bas')}>
                            Facturer ce devis
                          </Link>
                        ) : (
                          <span className="sous">{d.statut === 'refuse' ? 'Aucune' : 'Pas encore'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {filtres.length > 0 && (
            <div className="suite">
              <div>
                {affiches.length} devis affiché{affiches.length > 1 ? 's' : ''} sur {filtres.length}
              </div>
              {!tout && filtres.length > PAGE && (
                <Link href={lien(etat, `${etat || recherche ? '&' : ''}tout=1`)} className="lien-action">
                  Afficher les plus anciens
                </Link>
              )}
            </div>
          )}
        </>
      )}
    </>
  )
}
