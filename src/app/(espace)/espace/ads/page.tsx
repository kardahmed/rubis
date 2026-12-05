import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { TableAdsetsClient, TableBudgetsClient, TableCampagnesClient } from '@/components/espace'
import { Remarque } from '@/components/plan'
import { Entete, LienBouton, Tuiles, type Chiffre } from '@/components/ui'
import { partDe } from '@/lib/budgets'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { lireMesAds, lireMonEspace, nomBudgetClient } from '@/lib/espace-client'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Ads' }

// L'espace Ads d'un client : son budget, ce qu'il a consommé, et ses campagnes avec leur objectif et leur résultat.
// Un particulier regarde. Une entreprise en mode « Bon de commande » crée aussi ses bons de commande et demande une campagne.
export default async function AdsClient() {
  const [espace, ads] = await Promise.all([lireMonEspace(), lireMesAds()])
  if (!espace) notFound()
  const jour = aujourdhui()
  const { client } = espace
  const bc = client.budget_ads === 'bc'
  // Une entreprise demande une campagne ; en mode « Bon de commande », elle crée aussi ses bons de commande. Un particulier regarde.
  const entreprise = client.type === 'pro'
  const cree = bc && entreprise
  const ouverts = ads.budgets.filter((b) => b.etat === 'ouvert')
  const budget = ouverts.reduce((s, b) => s + b.budget, 0)
  const consomme = ouverts.reduce((s, b) => s + b.consomme, 0)
  const courant = ouverts[0]
  const enAttente = ads.budgets.filter((b) => b.etat === 'attente')
  const ce = bc ? 'bon de commande' : 'budget'

  // Les campagnes des budgets en cours d'abord, puis les autres ; dans chaque groupe, les terminées à la fin.
  const rang = (c: (typeof ads.campagnes)[number]) => (ouverts.some((b) => b.id === c.budget_id) ? 0 : 2) + (c.etat === 'terminee' ? 1 : 0)
  const campagnes = [...ads.campagnes].sort((a, b) => rang(a) - rang(b))
  const enCours = campagnes.filter((c) => ouverts.some((b) => b.id === c.budget_id))
  const lancees = enCours.filter((c) => c.etat !== 'alancer')
  const avecAdsets = campagnes.filter((c) => c.adsets && c.adsets.length > 0)

  const chiffres: Chiffre[] = [
    { label: 'Budget disponible', valeur: da(Math.max(0, budget - consomme)), note: ouverts.length ? `sur ${da(budget)}${bc ? '' : ' payés'}` : `Aucun ${ce} en cours` },
    { label: 'Budget consommé', valeur: da(consomme), note: ouverts.length ? `${partDe(consomme, budget) || '0\u00A0%'} du ${ce}` : 'Rien pour l’instant' },
    courant
      ? bc
        ? { label: 'Bon de commande en cours', valeur: nomBudgetClient(courant), note: `du ${dateFr(courant.date)}, ${da(courant.budget)}` }
        : { label: 'Budget payé', valeur: da(budget), note: courant.paye_le ? `Paiement reçu le ${dateFr(courant.paye_le)}` : nomBudgetClient(courant) }
      : { label: bc ? 'Bon de commande en cours' : 'Budget payé', valeur: '—', note: bc ? (enAttente.length ? 'En attente de validation' : 'Aucun pour l’instant') : 'Aucun pour l’instant' },
  ]

  return (
    <>
      <Entete
        titre="Ads"
        sous="Vos campagnes, vos résultats et votre budget."
        actions={
          entreprise ? (
            <>
              {cree && (
                <LienBouton href="/espace/bon-de-commande" genre="principal" icone="plus">
                  Créer un bon de commande
                </LienBouton>
              )}
              <LienBouton href="/espace/demande">Demander une campagne</LienBouton>
            </>
          ) : undefined
        }
      />
      {client.budget_ads === 'compte_client' ? (
        <p className="sous">Vous payez la publicité sur votre propre compte : pas de bon de commande ni de budget ici.</p>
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

      {ads.demandes.length > 0 && (
        <section className="pile">
          <h2>Demandes de campagne</h2>
          <dl className="coordonnees">
            {ads.demandes.map((d) => (
              <div key={d.id}>
                <dt>
                  Envoyée le {dateFr(d.date)} : {d.etat === 'traitee' ? 'traitée par votre agence' : 'plan média en préparation'}
                </dt>
                <dd style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>{d.texte}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {ouverts.length > 0 && (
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

      <section className="pile">
        <h2>Campagnes</h2>
        {campagnes.length === 0 ? (
          <p className="sous">Aucune campagne pour l’instant. Votre agence prépare votre plan média : vos campagnes apparaîtront ici.</p>
        ) : (
          <TableCampagnesClient campagnes={campagnes} jour={jour} />
        )}
      </section>

      {avecAdsets.length > 0 && (
        <section className="pile">
          <h2>Ad sets et ads</h2>
          <TableAdsetsClient campagnes={avecAdsets} />
        </section>
      )}
    </>
  )
}
