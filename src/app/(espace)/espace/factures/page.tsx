import type { Metadata } from 'next'
import { PastilleFacture } from '@/components/pastilles'
import { Entete, Tuiles, type Chiffre } from '@/components/ui'
import { aujourdhui, dateFr, etatFacture } from '@/lib/calculs'
import { lireMesFactures } from '@/lib/espace-client'
import { da } from '@/lib/format'
import { MODES } from '@/lib/modes'

export const metadata: Metadata = { title: 'Factures et paiements' }

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

// Les factures du client, ce qu'il reste à payer, et ses paiements reçus.
export default async function FacturesEtPaiements() {
  const { factures: lues } = await lireMesFactures()
  const jour = aujourdhui()
  const annee = jour.slice(0, 4)
  const factures = lues.map((f) => ({ ...f, ...etatFacture({ ...f, statut: 'validee' }, jour) }))
  const ouvertes = factures.filter((f) => f.reste > 0 && f.etat !== 'annulee')
  const deLAnnee = factures.filter((f) => f.date.startsWith(annee) && f.etat !== 'annulee')
  const paiements = factures
    .flatMap((f) => f.paiements.map((p) => ({ ...p, facture: f.numero })))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
  const payes = paiements.filter((p) => p.date.startsWith(annee))
  const prochaine = [...ouvertes].sort((a, b) => (a.echeance < b.echeance ? -1 : 1))[0]

  const chiffres: Chiffre[] = [
    {
      label: 'Reste à payer',
      valeur: da(ouvertes.reduce((s, f) => s + f.reste, 0)),
      note: ouvertes.length ? `${pluriel(ouvertes.length, 'facture')}, échéance le ${dateFr(prochaine.echeance)}` : 'Aucune facture en attente',
    },
    { label: `Payé en ${annee}`, valeur: da(payes.reduce((s, p) => s + p.montant, 0)), note: payes.length ? pluriel(payes.length, 'paiement') : 'Aucun paiement cette année' },
    { label: `Facturé en ${annee}`, valeur: da(deLAnnee.reduce((s, f) => s + f.total - f.avoir, 0)), note: deLAnnee.length ? pluriel(deLAnnee.length, 'facture') : 'Aucune facture cette année' },
  ]

  return (
    <>
      <Entete titre="Factures et paiements" sous={`${pluriel(deLAnnee.length, 'facture')} en ${annee}`} />
      <Tuiles chiffres={chiffres} />
      <section className="pile">
        <h2>Factures</h2>
        {factures.length === 0 ? (
          <p className="sous">Aucune facture pour l’instant.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 980 }}>
              <thead>
                <tr>
                  <th scope="col">N°</th>
                  <th scope="col">Objet</th>
                  <th scope="col">Date</th>
                  <th scope="col">Échéance</th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                  <th scope="col" className="num">
                    Reste à payer
                  </th>
                  <th scope="col">État</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {factures.map((f) => (
                  <tr key={f.id}>
                    <td className="fort" style={{ whiteSpace: 'nowrap' }}>
                      {f.numero}
                    </td>
                    <td>
                      <div className="deux-lignes">
                        <span style={{ overflowWrap: 'anywhere' }}>{f.objet || f.lignes.map((l) => l.designation).join(', ')}</span>
                        {f.tranches && f.tranches > 1 && f.tranche && (
                          <span className="petit">
                            Tranche {f.tranche} sur {f.tranches}
                            {f.devis_numero ? `, devis ${f.devis_numero}` : ''}
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(f.date)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(f.echeance)}</td>
                    <td className="num">{da(f.total)}</td>
                    <td className="num">{da(Math.max(0, f.reste))}</td>
                    <td>
                      <PastilleFacture etat={f.etat} retard={f.retard} />
                    </td>
                    <td>
                      <a href={`/espace/factures/${f.id}/pdf`} target="_blank" rel="noopener noreferrer" className="lien fort">
                        PDF
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="pile">
        <h2>Paiements</h2>
        {paiements.length === 0 ? (
          <p className="sous">Aucun paiement enregistré pour l’instant.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Mode</th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                  <th scope="col">Facture</th>
                </tr>
              </thead>
              <tbody>
                {paiements.map((p) => (
                  <tr key={p.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(p.date)}</td>
                    <td>{MODES[p.mode]}</td>
                    <td className="num">{da(p.montant)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{p.facture}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
