import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FiltreSocietes, compterParSociete, societeChoisie } from '@/components/FiltreSocietes'
import { PastilleFacture } from '@/components/pastilles'
import { Entete, Icone, Tuiles, classeBouton, type Chiffre } from '@/components/ui'
import { aujourdhui, dateFr, etatFacture } from '@/lib/calculs'
import { lireMesFactures, lireMonEspace, societesDeLEspace } from '@/lib/espace-client'
import { da } from '@/lib/format'
import { MODES } from '@/lib/modes'
import { cheminEspace, clientVu } from '@/lib/vue-client'

export const metadata: Metadata = { title: 'Factures et paiements' }

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

// Les factures du client, ce qu'il reste à payer, et ses paiements reçus. Un espace de groupe (maquette validée le 21/12/2026) :
// le filtre par société, la société de chaque facture, les totaux par société et les factures de l'année en un seul PDF.
export default async function FacturesEtPaiements({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const [espace, { factures: lues }, params] = await Promise.all([lireMonEspace(), lireMesFactures(), searchParams ?? Promise.resolve({} as Record<string, string | string[] | undefined>)])
  // Un project manager d'agence (27/12/2026) : les abonnements, les devis, les factures et les paiements restent au propriétaire.
  if (espace?.membre) notFound()
  const jour = aujourdhui()
  const annee = jour.slice(0, 4)
  const societes = societesDeLEspace(espace)
  const groupe = societes.length > 1
  const choisie = societeChoisie(societes, params.societe)
  const toutes = lues.map((f) => ({ ...f, ...etatFacture({ ...f, statut: 'validee' }, jour) }))
  const factures = choisie ? toutes.filter((f) => f.societe?.id === choisie) : toutes
  const ouvertes = factures.filter((f) => f.reste > 0 && f.etat !== 'annulee')
  const deLAnnee = factures.filter((f) => f.date.startsWith(annee) && f.etat !== 'annulee')
  const paiements = factures
    .flatMap((f) => f.paiements.map((p) => ({ ...p, facture: f.numero })))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
  const payes = paiements.filter((p) => p.date.startsWith(annee))
  const prochaine = [...ouvertes].sort((a, b) => (a.echeance < b.echeance ? -1 : 1))[0]

  // Par société (proposition 9) : ce que chacune a facturé et payé cette année, et ce qui lui reste à payer.
  const parSociete = societes.map((s) => {
    const siennes = toutes.filter((f) => f.societe?.id === s.id)
    return {
      s,
      facture: siennes.filter((f) => f.date.startsWith(annee) && f.etat !== 'annulee').reduce((n, f) => n + f.total - f.avoir, 0),
      paye: siennes.flatMap((f) => f.paiements).filter((p) => p.date.startsWith(annee)).reduce((n, p) => n + p.montant, 0),
      reste: siennes.filter((f) => f.reste > 0 && f.etat !== 'annulee').reduce((n, f) => n + f.reste, 0),
    }
  })
  // Les factures de l'année en un seul PDF (proposition 10), pour la société choisie. Dans ma vue client : mon recueil.
  const telecharger = deLAnnee.length
    ? clientVu()
      ? `/factures/pdf?ids=${deLAnnee.map((f) => f.id).join(',')}`
      : `/espace/factures/pdf?annee=${annee}${choisie ? `&societe=${choisie}` : ''}`
    : null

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
      <Entete
        titre="Factures et paiements"
        sous={groupe ? `Les factures de vos ${societes.length} sociétés, chacune à son nom.` : `${pluriel(deLAnnee.length, 'facture')} en ${annee}`}
        actions={
          telecharger ? (
            <a href={telecharger} target="_blank" rel="noopener noreferrer" className={classeBouton()}>
              <Icone nom="telecharger" />
              Télécharger les factures de {annee}
            </a>
          ) : undefined
        }
      />
      <FiltreSocietes societes={societes} comptes={compterParSociete(toutes, (f) => f.societe?.id)} choisie={choisie} base={cheminEspace('/espace/factures')} params={params} />
      <Tuiles chiffres={chiffres} />
      {groupe && !choisie && (
        <section className="pile">
          <h2>Par société</h2>
          <div className="tableau bloc">
            <table style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th scope="col">Société</th>
                  <th scope="col" className="num">
                    Facturé en {annee}
                  </th>
                  <th scope="col" className="num">
                    Payé en {annee}
                  </th>
                  <th scope="col" className="num">
                    Reste à payer
                  </th>
                </tr>
              </thead>
              <tbody>
                {parSociete.map(({ s, facture, paye, reste }) => (
                  <tr key={s.id}>
                    <td className="fort">{s.nom}</td>
                    <td className="num">{da(facture)}</td>
                    <td className="num">{da(paye)}</td>
                    <td className="num">{da(reste)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="pile">
        <h2>Factures</h2>
        {factures.length === 0 ? (
          <p className="sous">Aucune facture pour l’instant.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: groupe ? 1140 : 980 }}>
              <thead>
                <tr>
                  <th scope="col">N°</th>
                  {groupe && <th scope="col">Société</th>}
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
                    {groupe && <td>{f.societe?.nom ?? ''}</td>}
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
