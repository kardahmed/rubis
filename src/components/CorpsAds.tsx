import type { ReactNode } from 'react'
import { CampagnesClient } from '@/components/CampagnesClient'
import { TableAdsetsClient, TableBudgetsClient } from '@/components/espace'
import { Remarque } from '@/components/plan'
import { Tuiles, type Chiffre } from '@/components/ui'
import { partDe } from '@/lib/budgets'
import { dateFr } from '@/lib/calculs'
import type { ChoixColonnes, FiltresCampagnes } from '@/lib/colonnes-client'
import { nomBudgetClient, type MesAds } from '@/lib/espace-client'
import { da } from '@/lib/format'
import type { Client } from '@/lib/types'

// Le corps de la page Ads d'un client : son budget, ce qu'il a consommé, ses bons de commande, la répartition,
// ses campagnes, et ses ad sets si je les rends visibles. Le client le voit pour lui-même ; l'agence, pour chacun de ses clients.
// « tableau » : l'adresse de la page, la recherche et les filtres pris, et les colonnes choisies par le compte connecté.
// « carte » : la carte animée (maquette validée le 21/12/2026), à la place de « Répartition du budget » ; rien quand la page
// n'a pas de carte à montrer. Sans « carte », la répartition reste (pages qui n'ont pas encore la carte).
export function CorpsAds({ budgetAds, ads, jour, vous = true, tableau, carte }: { budgetAds: Client['budget_ads']; ads: MesAds; jour: string; vous?: boolean; tableau: { base: string; filtres: FiltresCampagnes; choix: ChoixColonnes; garde?: [string, string][]; vue?: string; analyse?: boolean }; carte?: ReactNode }) {
  const bc = budgetAds === 'bc'
  const ouverts = ads.budgets.filter((b) => b.etat === 'ouvert')
  // Payé d'avance, sans budget en cours : les chiffres sont ceux de son dernier budget terminé (proposition du 17/12/2026).
  const dernier = ouverts.length || bc ? [] : ads.budgets.filter((b) => b.etat === 'termine').sort((x, y) => y.date.localeCompare(x.date)).slice(0, 1)
  const montres = ouverts.length ? ouverts : dernier
  const budget = montres.reduce((s, b) => s + b.budget, 0)
  const consomme = montres.reduce((s, b) => s + b.consomme, 0)
  const courant = montres[0]
  const enAttente = ads.budgets.filter((b) => b.etat === 'attente')
  const ce = bc ? 'bon de commande' : 'budget'

  // Les campagnes des budgets en cours d'abord, puis les autres ; dans chaque groupe, les terminées à la fin.
  const rang = (c: (typeof ads.campagnes)[number]) => (ouverts.some((b) => b.id === c.budget_id) ? 0 : 2) + (c.etat === 'terminee' ? 1 : 0)
  const campagnes = [...ads.campagnes].sort((a, b) => rang(a) - rang(b))
  const enCours = campagnes.filter((c) => ouverts.some((b) => b.id === c.budget_id))
  const lancees = enCours.filter((c) => c.etat !== 'alancer')
  const avecAdsets = campagnes.filter((c) => c.adsets && c.adsets.length > 0)

  const chiffres: Chiffre[] = [
    { label: 'Budget disponible', valeur: da(Math.max(0, budget - consomme)), note: montres.length ? `sur ${da(budget)}${bc ? '' : ' payés'}` : `Aucun ${ce} en cours` },
    { label: 'Budget consommé', valeur: da(consomme), note: montres.length ? `${partDe(consomme, budget) || '0\u00A0%'} du ${ce}` : 'Rien pour l’instant' },
    courant
      ? bc
        ? { label: 'Bon de commande en cours', valeur: nomBudgetClient(courant), note: `du ${dateFr(courant.date)}, ${da(courant.budget)}` }
        : { label: 'Budget payé', valeur: da(budget), note: courant.paye_le ? `Paiement reçu le ${dateFr(courant.paye_le)}` : nomBudgetClient(courant) }
      : { label: bc ? 'Bon de commande en cours' : 'Budget payé', valeur: '—', note: bc ? (enAttente.length ? 'En attente de validation' : 'Aucun pour l’instant') : 'Aucun pour l’instant' },
  ]

  return (
    <>
      {budgetAds === 'compte_client' ? (
        <p className="sous">{vous ? 'Vous payez la publicité sur votre propre compte : pas de bon de commande ni de budget ici.' : 'Ce client paie la publicité sur son propre compte : pas de bon de commande ni de budget ici.'}</p>
      ) : (
        <Tuiles chiffres={chiffres} />
      )}

      {bc && ads.budgets.length > 0 && (
        <section className="pile">
          <h2>Bons de commande</h2>
          <TableBudgetsClient budgets={ads.budgets} />
          {enAttente.map((b) => (
            <Remarque key={b.id}>{nomBudgetClient(b)} attend la validation de votre agence. Le budget s’ouvre ensuite.</Remarque>
          ))}
        </section>
      )}

      {vous && ads.demandes.some((d) => d.etat === 'envoyee') && (
        <Remarque>
          Une demande de campagne attend votre agence : suivez-la dans « Mes demandes ».
        </Remarque>
      )}

      {carte !== undefined ? carte : ouverts.length > 0 && (
        <section className="pile">
          <h2>Répartition du budget</h2>
          <div className="tableau bloc">
            <table style={{ minWidth: 620 }}>
              <thead>
                <tr>
                  <th scope="col">Campagne</th>
                  <th scope="col" className="num">
                    Consommé
                  </th>
                  <th scope="col" className="num">
                    Part du budget
                  </th>
                </tr>
              </thead>
              <tbody>
                {lancees.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div className="deux-lignes">
                        <span className="fort">{c.objectif}</span>
                        <span className="petit">{[c.plateforme, c.zone && `à ${c.zone}`].filter(Boolean).join(', ')}</span>
                      </div>
                    </td>
                    <td className="num">{da(c.consomme_da)}</td>
                    <td className="num">{partDe(c.consomme_da, budget) || '0\u00A0%'}</td>
                  </tr>
                ))}
                <tr>
                  <td>
                    <div className="deux-lignes">
                      <span className="fort">Disponible</span>
                      <span className="petit">Pas encore consommé</span>
                    </div>
                  </td>
                  <td className="num">{da(Math.max(0, budget - consomme))}</td>
                  <td className="num">{partDe(Math.max(0, budget - consomme), budget) || '0\u00A0%'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      <CampagnesClient ads={ads} campagnes={campagnes} jour={jour} vous={vous} base={tableau.base} filtres={tableau.filtres} choix={tableau.choix} garde={tableau.garde} vue={tableau.vue} analyse={tableau.analyse} />

      {avecAdsets.length > 0 && (
        <section className="pile">
          <h2>Ad sets et ads</h2>
          <TableAdsetsClient campagnes={avecAdsets} />
        </section>
      )}
    </>
  )
}
