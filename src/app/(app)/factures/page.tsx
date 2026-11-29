import type { Metadata } from 'next'
import Link from 'next/link'
import { PastilleFacture } from '@/components/pastilles'
import { Entete, Icone, LienBouton, Tuiles } from '@/components/ui'
import { aujourdhui, dateFr, etatFacture, nomMois, type EtatFacture } from '@/lib/calculs'
import { listerFactures, listerPaiements } from '@/lib/donnees'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Factures' }

const ETATS: [string, string, EtatFacture | null][] = [
  ['', 'Toutes', null],
  ['nonpayee', 'Non payées', 'nonpayee'],
  ['partielle', 'Partielles', 'partielle'],
  ['retard', 'En retard', 'retard'],
  ['payee', 'Payées', 'payee'],
]
const PAGE = 20
const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
const pluriel = (n: number) => `${n} facture${n > 1 ? 's' : ''}`

export default async function Factures({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; etat?: string | string[]; tout?: string | string[] }>
}) {
  const params = await searchParams
  const recherche = un(params.q)
  const etat = un(params.etat)
  const tout = un(params.tout) === '1'
  const jour = aujourdhui()
  const annee = jour.slice(0, 4)
  const [brutes, paiements] = await Promise.all([listerFactures(), listerPaiements(`${annee}-01-01`, `${annee}-12-31`)])
  const factures = brutes.map((f) => ({ ...f, ...etatFacture(f, jour) }))

  const mot = recherche.trim().toLowerCase()
  const filtres = factures
    .filter((f) => !etat || f.etat === etat)
    .filter((f) => !mot || f.numero.toLowerCase().includes(mot) || f.client_nom.toLowerCase().includes(mot))
  const affichees = tout ? filtres : filtres.slice(0, PAGE)

  const ouvertes = factures.filter((f) => f.reste > 0)
  const enRetard = factures.filter((f) => f.etat === 'retard')
  const somme = (liste: { reste: number }[]) => liste.reduce((a, f) => a + f.reste, 0)
  const duMois = paiements.filter((p) => p.date.startsWith(jour.slice(0, 7))).reduce((a, p) => a + p.montant, 0)
  const delAnnee = paiements.reduce((a, p) => a + p.montant, 0)
  const lien = (e: string, extra = '') => {
    const p = new URLSearchParams()
    if (e) p.set('etat', e)
    if (recherche) p.set('q', recherche)
    const s = p.toString() + extra
    return s ? `/factures?${s}` : '/factures'
  }

  return (
    <>
      <Entete
        titre="Factures"
        sous={factures.length ? `${pluriel(factures.filter((f) => f.date.startsWith(annee)).length)} en ${annee}` : 'Aucune facture pour l’instant'}
        actions={
          <LienBouton href="/factures/nouvelle" genre="principal" icone="plus">
            Nouvelle facture
          </LienBouton>
        }
      />
      {factures.length === 0 ? (
        <div className="bloc vide">
          <p>Crée ta première facture, directement ou à partir d’un devis accepté.</p>
          <LienBouton href="/factures/nouvelle" icone="plus">
            Nouvelle facture
          </LienBouton>
        </div>
      ) : (
        <>
          <Tuiles
            chiffres={[
              { label: 'À encaisser', valeur: da(somme(ouvertes)), note: pluriel(ouvertes.length) },
              { label: 'En retard', valeur: da(somme(enRetard)), note: pluriel(enRetard.length), ...(enRetard.length ? { ton: 'alerte' as const, icone: 'alerte' as const } : {}) },
              { label: `Encaissé en ${nomMois(jour)}`, valeur: da(duMois), note: `${da(delAnnee)} depuis janvier` },
            ]}
          />
          <div className="ligne entre">
            <nav className="onglets controle" aria-label="Filtrer par état">
              {ETATS.map(([cle, label, e]) => (
                <Link key={cle} href={lien(cle)} aria-current={etat === cle ? 'true' : undefined}>
                  {label}
                  <span>{e ? factures.filter((f) => f.etat === e).length : factures.length}</span>
                </Link>
              ))}
            </nav>
            <form className="ligne" role="search" style={{ flex: '1 1 280px', justifyContent: 'flex-end' }}>
              {etat && <input type="hidden" name="etat" value={etat} />}
              <div className="recherche controle">
                <Icone nom="recherche" />
                <input type="search" name="q" defaultValue={recherche} aria-label="Rechercher une facture ou un client" placeholder="Rechercher une facture ou un client" />
              </div>
            </form>
          </div>
          {filtres.length === 0 ? (
            <p className="sous">Aucune facture ne correspond.</p>
          ) : (
            <div className="tableau bloc">
              <table style={{ minWidth: 980 }}>
                <thead>
                  <tr>
                    <th scope="col">N°</th>
                    <th scope="col">Client</th>
                    <th scope="col">Date</th>
                    <th scope="col">Échéance</th>
                    <th scope="col" className="num">
                      Montant
                    </th>
                    <th scope="col" className="num">
                      Payé
                    </th>
                    <th scope="col" className="num">
                      Reste à payer
                    </th>
                    <th scope="col">État</th>
                  </tr>
                </thead>
                <tbody>
                  {affichees.map((f) => (
                    <tr key={f.id}>
                      <td>
                        <Link href={`/factures/${f.id}`} className="numero">
                          {f.numero}
                        </Link>
                      </td>
                      <td className="fort">{f.client_nom}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{dateFr(f.date)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{dateFr(f.echeance)}</td>
                      <td className="num">{da(f.total)}</td>
                      <td className={f.paye ? 'num' : 'num sous'}>{da(f.paye)}</td>
                      <td className={f.reste ? 'num fort' : 'num sous'}>{da(f.reste)}</td>
                      <td>
                        <PastilleFacture etat={f.etat} retard={f.retard} />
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
                {affichees.length} facture{affichees.length > 1 ? 's affichées' : ' affichée'} sur {filtres.length}
              </div>
              {!tout && filtres.length > PAGE && (
                <Link href={lien(etat, `${etat || recherche ? '&' : ''}tout=1`)} className="lien-action">
                  Afficher les plus anciennes
                </Link>
              )}
            </div>
          )}
        </>
      )}
    </>
  )
}
