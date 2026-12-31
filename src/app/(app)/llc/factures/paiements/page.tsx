import type { Metadata } from 'next'
import Link from 'next/link'
import { ChoixDates } from '@/components/ChoixDates'
import { MenuFiltre } from '@/components/MenuFiltre'
import { Entete, Tuiles } from '@/components/ui'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { listerClientsLlc, listerEncaissementsLlc } from '@/lib/donnees-llc'
import { MOYENS_LLC, cartesMoyens, dansPeriode } from '@/lib/encaissements'
import { montantLlc, nomEncaissementLlc } from '@/lib/llc'
import { paramsPeriode, periodeDe } from '@/lib/periodes'

export const metadata: Metadata = { title: 'Encaissements de la LLC' }

const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
const DEVISES: ['USD' | 'EUR', string][] = [
  ['USD', 'En dollars'],
  ['EUR', 'En euros'],
]

// Les encaissements de la LLC (30/12/2026) : une carte par moyen (espèces, chèque, virement, Stripe), dans chaque devise à part,
// pour la période choisie ; un clic sur une carte filtre la liste sur ce moyen.
export default async function EncaissementsLlc({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const f = { client: un(sp.client), mode: un(sp.mode), devise: un(sp.devise) }
  const jour = aujourdhui()
  const periode = periodeDe(un(sp.periode), un(sp.du), un(sp.au), jour)
  const [tous, clients] = await Promise.all([listerEncaissementsLlc(), listerClientsLlc()])
  const dansFiltres = tous.filter((p) => (!f.client || p.client_id === f.client) && dansPeriode(p.date, periode))
  const devises = DEVISES.filter(([d]) => d === 'USD' || dansFiltres.some((p) => p.devise === d))
  const liste = dansFiltres.filter((p) => (!f.mode || p.mode === f.mode) && (!f.devise || p.devise === f.devise))
  const adresse = (o: Partial<typeof f> = {}) => {
    const u = new URLSearchParams()
    for (const [k, x] of Object.entries({ ...f, ...o })) if (x) u.set(k, x)
    for (const [k, x] of paramsPeriode(periode)) u.set(k, x)
    const s = u.toString()
    return s ? `/llc/factures/paiements?${s}` : '/llc/factures/paiements'
  }
  const filtre = !!(f.client || f.mode || periode.cle)
  return (
    <>
      <Entete retour={{ href: '/llc/factures', label: 'Factures de la LLC' }} titre="Encaissements de la LLC" sous={periode.cle ? periode.label : undefined} />
      <div className="barre-filtres">
        <MenuFiltre
          label="Client"
          valeur={clients.find((c) => c.id === f.client)?.nom ?? 'Tous'}
          actif={!!f.client}
          choix={[{ label: 'Tous', href: adresse({ client: '' }), on: !f.client }, ...clients.map((c) => ({ label: c.nom, href: adresse({ client: c.id }), on: f.client === c.id }))]}
        />
        {filtre && (
          <Link href="/llc/factures/paiements" className="lien-effacer">
            Effacer
          </Link>
        )}
        <ChoixDates chemin="/llc/factures/paiements" autres={new URL(adresse(), 'http://x').searchParams.toString()} cle={periode.cle} du={periode.depuis} au={periode.jusqua} jour={jour} />
      </div>
      {devises.map(([d, nom]) => (
        <section key={d} className="pile" style={{ gap: 10 }}>
          {devises.length > 1 && <h2>{nom}</h2>}
          <Tuiles
            chiffres={cartesMoyens(
              dansFiltres.filter((p) => p.devise === d),
              MOYENS_LLC,
              (n) => montantLlc(n, d),
              (m) => (f.mode === m && f.devise === d ? adresse({ mode: '', devise: '' }) : adresse({ mode: m, devise: d })),
              f.devise === d ? f.mode : '',
            )}
          />
        </section>
      ))}
      {liste.length === 0 ? (
        <p className="sous">Aucun encaissement ne correspond.</p>
      ) : (
        <div className="tableau bloc pj-defile haut">
          <table style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Facture</th>
                <th scope="col">Client</th>
                <th scope="col">Moyen</th>
                <th scope="col" className="num">
                  Montant
                </th>
              </tr>
            </thead>
            <tbody>
              {liste.map((p) => (
                <tr key={p.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{dateFr(p.date)}</td>
                  <td>
                    <Link href={`/llc/factures/${p.facture_id}`} className="numero">
                      {p.facture_numero}
                    </Link>
                  </td>
                  <td className="fort">{p.client_nom}</td>
                  <td>
                    {nomEncaissementLlc(p)}
                    {p.cheque_banque ? `, ${p.cheque_banque}` : ''}
                    {p.justificatif ? (
                      <>
                        {', '}
                        <a href={`/justificatifs/${p.id}?llc=1`} target="_blank" rel="noreferrer">
                          photo
                        </a>
                      </>
                    ) : null}
                  </td>
                  <td className="num fort">{montantLlc(p.montant, p.devise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
