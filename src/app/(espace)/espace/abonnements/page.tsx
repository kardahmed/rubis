import type { Metadata } from 'next'
import { PastilleEcheance } from '@/components/pastilles'
import { Remarque } from '@/components/plan'
import { Entete, Tuiles, type Chiffre } from '@/components/ui'
import { aujourdhui, dateFr, joursEntre } from '@/lib/calculs'
import { lireMesAbonnements } from '@/lib/espace-client'
import { da, usd } from '@/lib/format'

export const metadata: Metadata = { title: 'Abonnements' }

// Ce que le client renouvelle chaque année : son domaine, ses e-mails, son hébergement… avec le prix et la prochaine échéance.
export default async function Abonnements() {
  const abonnements = await lireMesAbonnements()
  const jour = aujourdhui()
  const elements = abonnements
    .flatMap((a) => a.elements.map((e) => ({ ...e, echeance: a.echeance, dans: joursEntre(jour, a.echeance) })))
    .sort((a, b) => (a.echeance < b.echeance ? -1 : 1))
  const prochain = elements[0]
  const enDollars = elements.some((e) => e.devise === 'USD')
  const dans = (n: number) => (n < 0 ? `en retard de ${-n} ${-n > 1 ? 'jours' : 'jour'}` : n === 0 ? 'aujourd’hui' : `dans ${n} ${n > 1 ? 'jours' : 'jour'}`)

  const chiffres: Chiffre[] = [
    { label: elements.length > 1 ? 'Éléments' : 'Élément', valeur: String(elements.length), note: elements.length ? 'Renouvelés chaque année' : 'Aucun abonnement' },
    { label: 'Prochaine échéance', valeur: prochain ? dateFr(prochain.echeance) : '—', note: prochain ? `${prochain.nom}, ${dans(prochain.dans)}` : 'Rien à renouveler' },
  ]

  return (
    <>
      <Entete titre="Abonnements" sous="Votre domaine, vos e-mails et votre hébergement." />
      <Tuiles chiffres={chiffres} />
      <section className="pile">
        <h2>Vos abonnements</h2>
        {elements.length === 0 ? (
          <p className="sous">Aucun abonnement pour l’instant.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th scope="col">Élément</th>
                  <th scope="col" className="num">
                    Prix par an
                  </th>
                  <th scope="col">Prochaine échéance</th>
                  <th scope="col">État</th>
                </tr>
              </thead>
              <tbody>
                {elements.map((e, i) => (
                  <tr key={i}>
                    <td className="fort">{e.nom}</td>
                    <td className="num">{e.devise === 'USD' ? usd(e.prix) : da(e.prix)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(e.echeance)}</td>
                    <td>
                      <PastilleEcheance dans={e.dans} alerte={30} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {enDollars && <Remarque>Les prix en dollars sont facturés en DA, au taux du jour de la facture.</Remarque>}
      </section>
    </>
  )
}
