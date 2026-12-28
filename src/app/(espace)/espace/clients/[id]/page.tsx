import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { lireAnalyse, lireFiltres } from '@/components/CampagnesClient'
import { CorpsAds } from '@/components/CorpsAds'
import { Pastille } from '@/components/pastilles'
import { Remarque } from '@/components/plan'
import { Entete, LienBouton } from '@/components/ui'
import { etatAcces, plateformesDemandees } from '@/lib/acces'
import { champsDemande } from '@/lib/ads'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { lireAdsClientAgence, lireClientAgence, lireMonEspace } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Client' }

const STATUTS: Record<string, { label: string; genre: 'attention' | 'ok' | 'discret' }> = {
  envoyee: { label: 'En attente', genre: 'attention' },
  preparee: { label: 'Campagne préparée', genre: 'ok' },
  classee: { label: 'Classée', genre: 'discret' },
  traitee: { label: 'Traitée', genre: 'discret' },
}

// L'espace d'une agence : la vue d'un de ses clients, aux prix de ses bons de commande.
// Ses campagnes, ses résultats, son budget, ses accès et ses demandes. Elle crée ses bons de commande et demande ses campagnes.
export default async function ClientDeLAgence({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, filtresPris] = await Promise.all([params, searchParams])
  const [espace, fiche] = await Promise.all([lireMonEspace(), lireClientAgence(id)])
  if (!espace || espace.client.type !== 'agence' || !fiche) notFound()
  const ads = await lireAdsClientAgence(id)
  const { client, acces } = fiche
  const jour = aujourdhui()
  const demandees = plateformesDemandees(client.plateformes)
  const de = (p: string) => acces.find((a) => a.plateforme === p)
  const recus = demandees.filter((p) => de(p)?.recu_le).length
  const avecPlan = ads.budgets.some((b) => b.etat === 'ouvert' || b.etat === 'termine')

  return (
    <>
      <Entete
        retour={{ href: '/espace/clients', label: 'Mes clients' }}
        titre={client.nom}
        sous="Ses campagnes, ses résultats et son budget."
        actions={
          <>
            {avecPlan && <LienBouton href={`/espace/clients/${client.id}/plan`}>Plan média</LienBouton>}
            {client.budget_ads === 'bc' && (
              <LienBouton href={`/espace/clients/${client.id}/bon-de-commande`} icone="plus">
                Créer un bon de commande
              </LienBouton>
            )}
            <LienBouton href={`/espace/clients/${client.id}/demande`} genre="principal" icone="megaphone">
              Demander une campagne
            </LienBouton>
            {(ads.budgets.length > 0 || ads.campagnes.length > 0) && (
              <LienBouton href={`/espace/clients/${client.id}/rapport`} icone="telecharger">
                Télécharger le rapport
              </LienBouton>
            )}
          </>
        }
      />

      <section className="pile">
        <div className="ligne entre">
          <h2>Accès</h2>
          {demandees.length > 0 && (
            <span className="sous">
              {recus} accès {recus > 1 ? 'reçus' : 'reçu'} sur {demandees.length}
            </span>
          )}
        </div>
        {demandees.length === 0 ? (
          <p className="sous">Votre agence ne demande aucun accès pour ce client pour l’instant.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 560 }}>
              <tbody>
                {demandees.map((p) => {
                  const a = de(p)
                  const etat = etatAcces(a)
                  return (
                    <tr key={p}>
                      <td className="fort">{p}</td>
                      <td>
                        {etat === 'recu' ? (
                          <Pastille genre="ok" icone="coche">
                            Accès reçu
                          </Pastille>
                        ) : etat === 'attente' ? (
                          <Pastille genre="attention" icone="horloge">
                            Partagé le {dateFr(a?.fait_le)}, en attente de confirmation
                          </Pastille>
                        ) : (
                          <Pastille genre="discret" icone="crayon">
                            À partager
                          </Pastille>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {demandees.length > 0 && recus < demandees.length && (
          <div className="ligne">
            <LienBouton href={`/espace/clients/${client.id}/acces`} icone="cadenas">
              Partager ses accès
            </LienBouton>
          </div>
        )}
      </section>

      <CorpsAds budgetAds={client.budget_ads} ads={ads} jour={jour} vous={false} tableau={{ base: `/espace/clients/${client.id}`, filtres: lireFiltres(filtresPris), choix: espace.colonnes, analyse: lireAnalyse(filtresPris) }} />

      {ads.demandes.length > 0 && (
        <section className="pile">
          <h2>Demandes de campagne</h2>
          <div className="tableau bloc">
            <table style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th scope="col">Envoyée le</th>
                  <th scope="col">Demande</th>
                  <th scope="col">Statut</th>
                </tr>
              </thead>
              <tbody>
                {ads.demandes.map((d) => {
                  const c = champsDemande(d.texte)
                  const resume = [c['Plateforme'], c['Objectif de campagne'] ?? c['Objectif'], c['Lieu de conversion'], c['Objectif de performance']].filter(Boolean).join(', ')
                  const statut = STATUTS[d.etat] ?? STATUTS.traitee
                  return (
                    <tr key={d.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{dateFr(d.date)}</td>
                      <td>
                        <details>
                          <summary style={{ cursor: 'pointer' }}>
                            <span className="fort">{resume || 'Demande de campagne'}</span>
                            <span className="petit" style={{ display: 'block' }}>
                              {[c['Zone'], c['Budget souhaité']].filter(Boolean).join(', ')}
                            </span>
                          </summary>
                          <p className="sous" style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere', marginTop: 8 }}>
                            {d.texte}
                          </p>
                        </details>
                      </td>
                      <td>
                        <Pastille genre={statut.genre} icone={statut.genre === 'ok' ? 'coche' : statut.genre === 'attention' ? 'horloge' : 'croix'}>
                          {statut.label}
                        </Pastille>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <Remarque>
        Ce client ne voit pas Rubis : vous suivez tout ici, pour lui.
      </Remarque>
    </>
  )
}
