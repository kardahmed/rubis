import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PastilleDevisClient, TableBudgetsClient } from '@/components/espace'
import { FiltreSocietes, compterParSociete, societeChoisie } from '@/components/FiltreSocietes'
import { Remarque } from '@/components/plan'
import { Entete, LienBouton } from '@/components/ui'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { devisAAccepter, devisExpire, lireMesAds, lireMesDevis, lireMonEspace, nomBudgetClient, objetDevis, societesDeLEspace } from '@/lib/espace-client'
import { da } from '@/lib/format'
import { cheminEspace } from '@/lib/vue-client'

export const metadata: Metadata = { title: 'Devis et bons de commande' }

// Les devis préparés par l'agence (le client les accepte ici) et, en mode « Bon de commande », ses bons de commande.
// Un espace de groupe (maquette validée le 21/12/2026) : le filtre par société et la société de chaque devis.
export default async function DevisEtBonsDeCommande({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const [espace, ads, tous, params] = await Promise.all([lireMonEspace(), lireMesAds(), lireMesDevis(), searchParams ?? Promise.resolve({} as Record<string, string | string[] | undefined>)])
  if (!espace) notFound()
  const jour = aujourdhui()
  const bc = espace.client.budget_ads === 'bc'
  const cree = bc && espace.client.type === 'pro'
  const societes = societesDeLEspace(espace)
  const groupe = societes.length > 1
  const choisie = societeChoisie(societes, params.societe)
  const devis = choisie ? tous.filter((d) => d.societe?.id === choisie) : tous
  const tousBons = ads.budgets.filter((b) => b.genre === 'bc')
  const bons = choisie ? tousBons.filter((b) => b.societe_id === choisie) : tousBons
  const aAccepter = devis.filter((d) => devisAAccepter(d) && !devisExpire(d, jour))
  return (
    <>
      <Entete
        titre="Devis et bons de commande"
        sous={bc ? `${devis.length} devis, ${bons.length} ${bons.length > 1 ? 'bons de commande' : 'bon de commande'}` : `${devis.length} devis`}
        actions={
          cree ? (
            <LienBouton href="/espace/bon-de-commande" genre="principal" icone="plus">
              Créer un bon de commande
            </LienBouton>
          ) : undefined
        }
      />
      <FiltreSocietes
        societes={societes}
        comptes={compterParSociete([...tous.map((d) => d.societe?.id), ...(bc ? tousBons.map((b) => b.societe_id) : [])], (id) => id)}
        choisie={choisie}
        base={cheminEspace('/espace/devis')}
        params={params}
      />
      {bc && (
        <section className="pile">
          <h2>Bons de commande</h2>
          {bons.length === 0 ? <p className="sous">Aucun bon de commande pour l’instant.</p> : <TableBudgetsClient budgets={bons} />}
          {bons
            .filter((b) => b.etat === 'attente')
            .map((b) => (
              <Remarque key={b.id}>{nomBudgetClient(b)} attend la validation de votre agence. Le budget s’ouvre ensuite.</Remarque>
            ))}
        </section>
      )}
      <section className="pile">
        <h2>Devis</h2>
        {devis.length === 0 ? (
          <p className="sous">Aucun devis pour l’instant.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: groupe ? 980 : 820 }}>
              <thead>
                <tr>
                  <th scope="col">N°</th>
                  {groupe && <th scope="col">Société</th>}
                  <th scope="col">Objet</th>
                  <th scope="col">Date</th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                  <th scope="col">État</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {devis.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <Link href={`/espace/devis/${d.id}`} className="fort" style={{ whiteSpace: 'nowrap' }}>
                        {d.numero}
                      </Link>
                    </td>
                    {groupe && <td>{d.societe?.nom ?? ''}</td>}
                    <td style={{ overflowWrap: 'anywhere' }}>{objetDevis(d)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(d.date)}</td>
                    <td className="num">{da(d.total)}</td>
                    <td>
                      <PastilleDevisClient devis={d} jour={jour} />
                    </td>
                    <td>
                      <div className="ligne" style={{ gap: 12, flexWrap: 'nowrap' }}>
                        <a href={`/espace/devis/${d.id}/pdf`} target="_blank" rel="noopener noreferrer" className="lien fort">
                          PDF
                        </a>
                        {devisAAccepter(d) && !devisExpire(d, jour) && (
                          <Link href={`/espace/devis/${d.id}`} className="lien fort">
                            Accepter
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {aAccepter.map((d) => (
          <Remarque key={d.id}>{d.numero} a été préparé par votre agence : il attend votre accord.</Remarque>
        ))}
      </section>
    </>
  )
}
