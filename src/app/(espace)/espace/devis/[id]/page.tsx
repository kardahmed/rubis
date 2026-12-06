import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PastilleDevisClient } from '@/components/espace'
import { FormAccepterDevis } from '@/components/FormAccepterDevis'
import { Remarque } from '@/components/plan'
import { Entete, classeBouton } from '@/components/ui'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { devisAAccepter, devisExpire, lireMesDevis } from '@/lib/espace-client'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Devis' }

// Un devis vu par le client : ses prestations, son total, et son accord à donner tant que l'offre est valable.
export default async function DevisDuClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const devis = (await lireMesDevis()).find((d) => d.id === id)
  if (!devis) notFound()
  const jour = aujourdhui()
  const expire = devisExpire(devis, jour)
  return (
    <>
      <Entete
        retour={{ href: '/espace/devis', label: 'Devis et bons de commande' }}
        titre={`Devis ${devis.numero}`}
        etiquette={<PastilleDevisClient devis={devis} jour={jour} />}
        sous={`Préparé par votre agence le ${dateFr(devis.envoye_le ?? devis.date)}.${devis.statut === 'accepte' && devis.repondu_le ? ` Accepté le ${dateFr(devis.repondu_le)}.` : ''}`}
        actions={
          <a href={`/espace/devis/${devis.id}/pdf`} target="_blank" rel="noopener noreferrer" className={classeBouton()}>
            PDF
          </a>
        }
      />
      <section className="pile">
        <h2>Prestations</h2>
        <div className="tableau bloc">
          <table style={{ minWidth: 560 }}>
            <thead>
              <tr>
                <th scope="col">Prestation</th>
                <th scope="col" className="num">
                  Montant
                </th>
              </tr>
            </thead>
            <tbody>
              {devis.lignes.map((l, i) => (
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
                  <td className="num">{da(l.net)}</td>
                </tr>
              ))}
              {(devis.remise_globale ?? 0) > 0 && (
                <>
                  <tr>
                    <td>Sous-total</td>
                    <td className="num">{da(devis.sous_total ?? devis.total)}</td>
                  </tr>
                  <tr>
                    <td>Remise</td>
                    <td className="num">−&nbsp;{da(devis.remise_globale ?? 0)}</td>
                  </tr>
                </>
              )}
              <tr>
                <td className="fort">Total</td>
                <td className="num" style={{ fontWeight: 700 }}>
                  {da(devis.total)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        {devis.annuels.length > 0 && (
          <>
            <h2>Puis chaque année</h2>
            <dl className="coordonnees">
              {devis.annuels.map((a, i) => (
                <div key={i}>
                  <dt>{a.nom}</dt>
                  <dd>{da(a.prix_an)} par an</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        {devisAAccepter(devis) && !expire && <FormAccepterDevis id={devis.id} />}
        {devisAAccepter(devis) && !expire && <Remarque>Votre accord est enregistré avec sa date. La facture vous est envoyée ensuite.</Remarque>}
        {devis.valable_jusqu && devisAAccepter(devis) && (
          <Remarque>{expire ? `Cette offre était valable jusqu’au ${dateFr(devis.valable_jusqu)} : demandez un nouveau devis à votre agence.` : `Offre valable jusqu’au ${dateFr(devis.valable_jusqu)}.`}</Remarque>
        )}
      </section>
    </>
  )
}
