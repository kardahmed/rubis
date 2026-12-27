import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FiltreSocietes, compterParSociete, societeChoisie } from '@/components/FiltreSocietes'
import { PastilleEcheance } from '@/components/pastilles'
import { Entete, Tuiles, type Chiffre } from '@/components/ui'
import { aujourdhui, dateFr, joursEntre } from '@/lib/calculs'
import { lireMesAbonnements, lireMonEspace, societesDeLEspace } from '@/lib/espace-client'
import { da } from '@/lib/format'
import { cheminEspace } from '@/lib/vue-client'

export const metadata: Metadata = { title: 'Abonnements' }

// Ce que le client renouvelle chaque année : son domaine, ses e-mails, son hébergement… avec le prix et la prochaine échéance.
// Le prix est en DA, jamais en dollars (21/12/2026). Un espace de groupe : le filtre par société et la société de chaque élément.
export default async function Abonnements({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const [espace, abonnements, params] = await Promise.all([lireMonEspace(), lireMesAbonnements(), searchParams ?? Promise.resolve({} as Record<string, string | string[] | undefined>)])
  // Un project manager d'agence (27/12/2026) : les abonnements, les devis, les factures et les paiements restent au propriétaire.
  if (espace?.membre) notFound()
  const jour = aujourdhui()
  const societes = societesDeLEspace(espace)
  const groupe = societes.length > 1
  const choisie = societeChoisie(societes, params.societe)
  const tous = abonnements
    .flatMap((a) => a.elements.map((e) => ({ ...e, echeance: a.echeance, dans: joursEntre(jour, a.echeance), societe_id: a.societe_id, societe: a.societe })))
    .sort((a, b) => (a.echeance < b.echeance ? -1 : 1))
  const elements = choisie ? tous.filter((e) => e.societe_id === choisie) : tous
  const prochain = elements[0]
  const dans = (n: number) => (n < 0 ? `en retard de ${-n} ${-n > 1 ? 'jours' : 'jour'}` : n === 0 ? 'aujourd’hui' : `dans ${n} ${n > 1 ? 'jours' : 'jour'}`)

  const chiffres: Chiffre[] = [
    { label: elements.length > 1 ? 'Éléments' : 'Élément', valeur: String(elements.length), note: elements.length ? 'Renouvelés chaque année' : 'Aucun abonnement' },
    { label: 'Prochaine échéance', valeur: prochain ? dateFr(prochain.echeance) : '—', note: prochain ? `${prochain.nom}, ${dans(prochain.dans)}` : 'Rien à renouveler' },
  ]

  return (
    <>
      <Entete titre="Abonnements" sous="Votre domaine, vos e-mails et votre hébergement." />
      <FiltreSocietes societes={societes} comptes={compterParSociete(tous, (e) => e.societe_id)} choisie={choisie} base={cheminEspace('/espace/abonnements')} params={params} />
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
                    <td className="fort">
                      {groupe && e.societe ? (
                        <div className="deux-lignes">
                          <span>{e.nom}</span>
                          <span className="petit" style={{ fontWeight: 400 }}>
                            {e.societe}
                          </span>
                        </div>
                      ) : (
                        e.nom
                      )}
                    </td>
                    <td className="num">{e.prix_da === null ? '—' : da(e.prix_da)}</td>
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
      </section>
    </>
  )
}
