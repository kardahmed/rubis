import type { Metadata } from 'next'
import Link from 'next/link'
import { PastilleFacture } from '@/components/pastilles'
import { Entete, Icone, LienBouton, Tuiles } from '@/components/ui'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { listerFacturesLlc } from '@/lib/donnees-llc'
import { HORS_CA, etatFactureLlc, montantLlc, nomPaiement, totalAPayer, type DeviseLlc } from '@/lib/llc'

export const metadata: Metadata = { title: 'Factures de la LLC' }

const ETATS: [string, string][] = [
  ['', 'Toutes'],
  ['brouillon', 'Brouillons'],
  ['nonpayee', 'Non payées'],
  ['retard', 'En retard'],
  ['payee', 'Payées'],
]
const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
const pluriel = (n: number) => `${n} facture${n > 1 ? 's' : ''}`

// Les factures de la LLC (partie 3, lot 2, maquette du 05/12/2026) : en dollars ou en euros, numérotées à part.
export default async function FacturesLlc({ searchParams }: { searchParams: Promise<{ q?: string | string[]; etat?: string | string[] }> }) {
  const params = await searchParams
  const recherche = un(params.q)
  const filtre = un(params.etat)
  const jour = aujourdhui()
  const liste = (await listerFacturesLlc()).map((f) => ({ ...f, ...etatFactureLlc(f, jour), total: totalAPayer(f) }))
  const factures = liste.filter((f) => f.etat !== 'brouillon')
  const brouillons = liste.length - factures.length

  // Les dollars et les euros ne s'additionnent pas : chaque total reste dans sa devise.
  const somme = (l: typeof liste, devise: DeviseLlc) => Math.round(l.filter((f) => f.devise === devise).reduce((t, f) => t + f.reste * 100, 0)) / 100
  const deuxDevises = (l: typeof liste) => {
    const usd = somme(l, 'USD')
    const eur = somme(l, 'EUR')
    return { valeur: usd || !eur ? montantLlc(usd, 'USD') : montantLlc(eur, 'EUR'), et: usd && eur ? `Et ${montantLlc(eur, 'EUR')}, ` : '' }
  }
  const ouvertes = factures.filter((f) => f.reste > 0)
  const enRetard = factures.filter((f) => f.etat === 'retard')
  const aEncaisser = deuxDevises(ouvertes)
  const retard = deuxDevises(enRetard)
  // Ce qui est encaissé cette année : les paiements reçus, dans leur devise.
  const annee = jour.slice(0, 4)
  const encaisse = (devise: DeviseLlc) =>
    Math.round(factures.filter((f) => f.devise === devise).reduce((t, f) => t + f.paiements.filter((p) => p.date.startsWith(annee)).reduce((u, p) => u + p.montant * 100, 0), 0)) / 100
  const encUsd = encaisse('USD')
  const encEur = encaisse('EUR')

  const mot = recherche.trim().toLowerCase()
  const affichees = liste
    .filter((f) => !filtre || f.etat === filtre)
    .filter((f) => !mot || (f.numero ?? 'brouillon').toLowerCase().includes(mot) || f.client_nom.toLowerCase().includes(mot))
  const lien = (e: string) => {
    const p = new URLSearchParams()
    if (e) p.set('etat', e)
    if (recherche) p.set('q', recherche)
    const s = p.toString()
    return s ? `/llc/factures?${s}` : '/llc/factures'
  }

  return (
    <>
      <Entete
        titre="Factures de la LLC"
        sous={liste.length ? `${pluriel(factures.length)}${brouillons ? `, ${brouillons} brouillon${brouillons > 1 ? 's' : ''}` : ''}, en dollars et en euros.` : 'Aucune facture pour l’instant.'}
        actions={
          <>
            <LienBouton href="/llc/factures/paiements" icone="banque">
              Encaissements
            </LienBouton>
            <LienBouton href="/llc/factures/nouvelle" genre="principal" icone="plus">
              Nouvelle facture
            </LienBouton>
          </>
        }
      />
      {liste.length === 0 ? (
        <div className="bloc vide">
          <p>Crée la première facture de la LLC : en dollars ou en euros, payée par Stripe ou par virement.</p>
          <LienBouton href="/llc/factures/nouvelle" icone="plus">
            Nouvelle facture
          </LienBouton>
        </div>
      ) : (
        <>
          <Tuiles
            chiffres={[
              { label: 'À encaisser', valeur: aEncaisser.valeur, note: `${aEncaisser.et}${pluriel(ouvertes.length)}${brouillons ? ', brouillons non comptés' : ''}` },
              { label: 'En retard', valeur: retard.valeur, note: `${retard.et}${pluriel(enRetard.length)}`, ...(enRetard.length ? { ton: 'alerte' as const, icone: 'alerte' as const } : {}) },
              { label: `Encaissé en ${annee}`, valeur: encUsd || !encEur ? montantLlc(encUsd, 'USD') : montantLlc(encEur, 'EUR'), note: encUsd && encEur ? `Et ${montantLlc(encEur, 'EUR')}` : 'Les paiements reçus' },
            ]}
          />
          <div className="ligne entre">
            <nav className="onglets controle" aria-label="Filtrer par état">
              {ETATS.map(([cle, label]) => (
                <Link key={cle} href={lien(cle)} aria-current={filtre === cle ? 'true' : undefined}>
                  {label}
                  <span>{cle ? liste.filter((f) => f.etat === cle).length : liste.length}</span>
                </Link>
              ))}
            </nav>
            <form className="ligne" role="search" style={{ flex: '1 1 280px', justifyContent: 'flex-end' }}>
              {filtre && <input type="hidden" name="etat" value={filtre} />}
              <div className="recherche controle">
                <Icone nom="recherche" />
                <input type="search" name="q" defaultValue={recherche} aria-label="Rechercher une facture ou un client" placeholder="Rechercher une facture ou un client" />
              </div>
            </form>
          </div>
          {affichees.length === 0 ? (
            <p className="sous">Aucune facture ne correspond.</p>
          ) : (
            <div className="tableau bloc">
              <table style={{ minWidth: 980 }}>
                <thead>
                  <tr>
                    <th scope="col">N°</th>
                    <th scope="col">Client</th>
                    <th scope="col">Pays</th>
                    <th scope="col">Date</th>
                    <th scope="col">Échéance</th>
                    <th scope="col" className="num">
                      Montant
                    </th>
                    <th scope="col">Payée par</th>
                    <th scope="col">État</th>
                  </tr>
                </thead>
                <tbody>
                  {affichees.map((f) => (
                    <tr key={f.id}>
                      <td>
                        <Link href={`/llc/factures/${f.id}`} className="numero">
                          {f.numero ?? 'Sans numéro'}
                        </Link>
                      </td>
                      <td className="fort">{f.client_nom}</td>
                      <td>{f.client_pays || <span className="sous">—</span>}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{dateFr(f.date)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{dateFr(f.echeance)}</td>
                      <td className="num">{montantLlc(f.total, f.devise)}</td>
                      <td>{nomPaiement(f.paiement)}</td>
                      <td>
                        <PastilleFacture etat={f.etat} retard={f.retard} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>{HORS_CA}</span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Les dollars et les euros ne s’additionnent pas : chaque total reste dans sa devise.</span>
      </p>
    </>
  )
}
