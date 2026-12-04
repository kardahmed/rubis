import type { Metadata } from 'next'
import Link from 'next/link'
import { Entete, Tuiles, type Chiffre } from '@/components/ui'
import { lireMesDevis, lireMesFactures } from '@/lib/espace-client'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Services' }

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

// Les autres prestations du client : celles de ses devis acceptés, et ce qu'il reste à payer dessus.
export default async function Services() {
  const [devis, { factures }] = await Promise.all([lireMesDevis(), lireMesFactures()])
  const acceptes = devis.filter((d) => d.statut === 'accepte')
  const prestations = acceptes.flatMap((d) => d.lignes.map((l) => ({ ...l, devis: d })))
  const desDevis = factures.filter((f) => acceptes.some((d) => d.id === f.devis_id))
  const reste = desDevis.reduce((s, f) => s + Math.max(0, f.reste), 0)

  const chiffres: Chiffre[] = [
    { label: 'Prestations', valeur: String(prestations.length), note: acceptes.length ? `Sur ${acceptes.length} devis` : 'Aucun devis accepté' },
    { label: 'Montant', valeur: da(prestations.reduce((s, l) => s + l.net, 0)), note: desDevis.length ? `Facturé en ${pluriel(desDevis.length, 'facture')}` : 'Pas encore facturé' },
    { label: 'Reste à payer', valeur: da(reste), note: reste > 0 ? 'Voir « Factures et paiements »' : 'Rien en attente' },
  ]

  return (
    <>
      <Entete titre="Services" sous="Vos autres prestations." />
      <Tuiles chiffres={chiffres} />
      <section className="pile">
        <h2>Prestations</h2>
        {prestations.length === 0 ? (
          <p className="sous">Aucune prestation pour l’instant. Elles apparaissent ici quand vous acceptez un devis.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th scope="col">Prestation</th>
                  <th scope="col">Devis</th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                </tr>
              </thead>
              <tbody>
                {prestations.map((l, i) => (
                  <tr key={i}>
                    <td>
                      <div className="deux-lignes">
                        <span className="fort">{l.designation}</span>
                        {l.description && (
                          <span className="petit" style={{ whiteSpace: 'pre-line' }}>
                            {l.description}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <Link href={`/espace/devis/${l.devis.id}`} className="lien fort" style={{ whiteSpace: 'nowrap' }}>
                        {l.devis.numero}
                      </Link>
                    </td>
                    <td className="num">{da(l.net)}</td>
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
