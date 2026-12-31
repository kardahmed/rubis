import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AbonnementsLlc } from '@/components/AbonnementsLlc'
import { BudgetsLlc } from '@/components/BudgetsLlc'
import { Pastille } from '@/components/pastilles'
import { listerProjetsClientLlc } from '@/lib/donnees-missions'
import { listerTransferts } from '@/lib/donnees-transferts'
import { ChoixDates } from '@/components/ChoixDates'
import { Diffusion } from '@/components/meta-campagnes'
import { Entete, Icone, LienBouton, Tuiles } from '@/components/ui'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { liensBudgetsLlc, lireClientLlc, listerBudgetsLlc, listerEncaissementsLlc } from '@/lib/donnees-llc'
import { MOYENS_LLC, cartesMoyens, dansPeriode } from '@/lib/encaissements'
import { paramsPeriode, periodeDe } from '@/lib/periodes'
import { dateCampagne, dollarsCampagneLlc, listerCampagnesClientLlc } from '@/lib/donnees-llc-campagnes'
import { usd } from '@/lib/format'
import { aFacturerLlc, montantLlc, nomBudgetLlc, nomDevise, nomPaiement } from '@/lib/llc'

export const metadata: Metadata = { title: 'Fiche client de la LLC' }

const Ligne = ({ label, valeur }: { label: string; valeur: string }) => (
  <div>
    <dt>{label}</dt>
    <dd>{valeur || <span className="sous">Non renseigné</span>}</dd>
  </div>
)
const pct = (n: number) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %`

// La fiche d'un client de la LLC (30/12/2026), en deux onglets : ses informations (sa marge et ses frais de transaction, vus par
// Ahmad seul) et ses campagnes de Meta, avec leur dépense réelle en dollars et ce qui lui est facturé dessus.
const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''

export default async function FicheClientLlc({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  const client = await lireClientLlc(id)
  if (!client) notFound()
  const onglet = sp.onglet === 'campagnes' || sp.onglet === 'budgets' || sp.onglet === 'abonnements' || sp.onglet === 'projets' ? sp.onglet : 'infos'
  const [transferts, projets] = await Promise.all([listerTransferts({ llc: client.id }), onglet === 'projets' ? listerProjetsClientLlc(client.id) : Promise.resolve([])])
  // Ses encaissements par moyen (30/12/2026), sur la période choisie, dans chaque devise à part.
  const jour = aujourdhui()
  const periode = periodeDe(un(sp.periode), un(sp.du), un(sp.au), jour)
  const encaissements = onglet === 'infos' ? (await listerEncaissementsLlc()).filter((p) => p.client_id === client.id && dansPeriode(p.date, periode)) : []
  const devises = (['USD', 'EUR'] as const).filter((d) => d === client.devise || encaissements.some((p) => p.devise === d))
  const suite = periode.cle ? `&${new URLSearchParams(paramsPeriode(periode)).toString()}` : ''
  const onglets: [string, string][] = [
    ['infos', 'Informations'],
    ['campagnes', 'Campagnes'],
    ['budgets', 'Budget Ads'],
    ['abonnements', 'Abonnements'],
    ['projets', 'Projets'],
  ]
  const [campagnes, liens, budgets] = onglet === 'campagnes' ? await Promise.all([listerCampagnesClientLlc(client.id), liensBudgetsLlc(client.id), listerBudgetsLlc(client.id)]) : [[], new Map<string, string>(), []]
  // Une campagne rattachée à un budget Ads (31/12/2026) est déjà payée par ce budget : rien à facturer sur sa dépense.
  const nomDe = new Map(budgets.map((b) => [b.id, nomBudgetLlc(b)]))
  const lignes = campagnes.map((c) => {
    const dollars = dollarsCampagneLlc(c)
    const budget = liens.get(c.id) ? (nomDe.get(liens.get(c.id) as string) ?? '') : ''
    return { c, dollars, budget, facture: dollars === null || budget ? null : aFacturerLlc(dollars, client) }
  })
  const connues = lignes.every((l) => l.dollars !== null)
  const totalDollars = lignes.reduce((a, l) => a + (l.dollars ?? 0), 0)
  const totalFacture = lignes.reduce((a, l) => a + (l.facture ?? 0), 0)
  return (
    <>
      <Entete
        retour={{ href: '/llc/clients', label: 'Clients de la LLC' }}
        titre={client.nom}
        sous={[client.pays, client.email].filter(Boolean).join(', ') || undefined}
        actions={
          onglet === 'campagnes' ? (
            <LienBouton href={`/llc/clients/${client.id}/campagnes`} genre="principal" icone="plus">
              Attribuer des campagnes
            </LienBouton>
          ) : onglet === 'budgets' ? (
            <>
              <LienBouton href={`/llc/clients/${client.id}/budget?genre=avance`} icone="plus">
                Budget payé d’avance
              </LienBouton>
              <LienBouton href={`/llc/clients/${client.id}/budget`} genre="principal" icone="plus">
                Nouveau bon de commande
              </LienBouton>
            </>
          ) : onglet === 'abonnements' ? (
            <LienBouton href={`/llc/abonnements/nouveau?client=${client.id}&depuis=${client.id}`} genre="principal" icone="plus">
              Ajouter un abonnement
            </LienBouton>
          ) : onglet === 'projets' ? undefined : (
            <>
              <LienBouton href={`/llc/clients/${client.id}/modifier`} icone="crayon">
                Modifier
              </LienBouton>
              {!client.en_ae && (
                <LienBouton href={`/llc/clients/${client.id}/transferer`} icone="cycle">
                  Transférer vers l’auto-entreprise
                </LienBouton>
              )}
            </>
          )
        }
      />
      {client.en_ae && (
        <div className="message ok" role="status" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <Icone nom="cycle" />
          <span>{transferts[0]?.sens === 'vers_ae' ? `Transféré vers l’auto-entreprise le ${dateFr(transferts[0].le)}.` : 'Transféré vers l’auto-entreprise.'} Ses factures émises restent ici.</span>
          <Link href={`/clients/${client.en_ae}?onglet=infos`} className="fort" style={{ marginLeft: 'auto' }}>
            Ouvrir sa fiche dans l’auto-entreprise
          </Link>
        </div>
      )}
      <nav className="onglets controle" aria-label="Fiche client" style={{ alignSelf: 'flex-start' }}>
        {onglets.map(([cle, nom]) => (
          <Link key={cle} href={cle === 'infos' ? `/llc/clients/${client.id}` : `/llc/clients/${client.id}?onglet=${cle}`} aria-current={cle === onglet ? 'true' : undefined}>
            {nom}
          </Link>
        ))}
      </nav>
      {onglet === 'infos' && (
        <section className="pile" style={{ gap: 12 }}>
          <div className="ligne entre" style={{ flexWrap: 'wrap', gap: 12 }}>
            <h2>Encaissements</h2>
            <ChoixDates chemin={`/llc/clients/${client.id}`} autres="" cle={periode.cle} du={periode.depuis} au={periode.jusqua} jour={jour} />
          </div>
          {devises.map((d) => (
            <Tuiles
              key={d}
              chiffres={cartesMoyens(
                encaissements.filter((p) => p.devise === d),
                MOYENS_LLC,
                (n) => montantLlc(n, d),
                (m) => `/llc/factures/paiements?client=${client.id}&mode=${m}&devise=${d}${suite}`,
              )}
            />
          ))}
        </section>
      )}
      {onglet === 'infos' && transferts.length > 0 && (
        <section className="pile" style={{ gap: 6 }}>
          <h2>Historique</h2>
          {transferts.map((t) => (
            <span key={t.id}>{t.sens === 'vers_llc' ? `Transféré de l’auto-entreprise vers la LLC le ${dateFr(t.le)}` : `Transféré de la LLC vers l’auto-entreprise le ${dateFr(t.le)}`}</span>
          ))}
        </section>
      )}
      {onglet === 'projets' &&
        (projets.length === 0 ? (
          <div className="bloc vide">
            <p>Aucun projet pour {client.nom}.</p>
          </div>
        ) : (
          <div className="tableau bloc pj-defile">
            <table style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th scope="col">Projet</th>
                  <th scope="col">Début</th>
                  <th scope="col">État</th>
                </tr>
              </thead>
              <tbody>
                {projets.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/clients/${p.client_id}/projets/${p.id}`} className="fort">
                        {p.nom}
                      </Link>
                    </td>
                    <td>{dateFr(p.debut)}</td>
                    <td>
                      {p.statut === 'termine' ? (
                        <Pastille genre="discret" icone="coche">
                          Terminé
                        </Pastille>
                      ) : (
                        <Pastille genre="ok" icone="horloge">
                          En cours
                        </Pastille>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      {onglet === 'infos' && (
        <section className="pile">
          <dl className="coordonnees">
            <Ligne label="Nom" valeur={client.nom} />
            <Ligne label="Pays" valeur={client.pays} />
            <Ligne label="Adresse" valeur={client.adresse} />
            <Ligne label="E-mail pour les factures" valeur={client.email} />
            <Ligne label="Numéro fiscal ou de TVA" valeur={client.numero_fiscal} />
            <Ligne label="Devise" valeur={nomDevise(client.devise)} />
            <Ligne label="Payé par" valeur={nomPaiement(client.paiement)} />
            <Ligne label="Marge" valeur={pct(client.marge_pct)} />
            <Ligne label="Frais de transaction" valeur={pct(client.frais_pct)} />
          </dl>
        </section>
      )}
      {onglet === 'budgets' && <BudgetsLlc client={client} />}
      {onglet === 'abonnements' && <AbonnementsLlc client={client.id} erreur={un(sp.erreur)} />}
      {onglet === 'campagnes' &&
        (lignes.length === 0 ? (
          <div className="bloc vide">
            <p>Aucune campagne attribuée à {client.nom}.</p>
            <LienBouton href={`/llc/clients/${client.id}/campagnes`} icone="plus">
              Attribuer des campagnes
            </LienBouton>
          </div>
        ) : (
          <div className="tableau bloc pj-defile haut">
            <table style={{ minWidth: 860 }}>
              <thead>
                <tr>
                  <th scope="col">Campagne</th>
                  <th scope="col">Compte pub</th>
                  <th scope="col">Diffusion</th>
                  <th scope="col">Début</th>
                  <th scope="col" className="num">
                    Dépense
                  </th>
                  <th scope="col" className="num">
                    À facturer
                  </th>
                </tr>
              </thead>
              <tbody>
                {lignes.map(({ c, dollars, budget, facture }) => (
                  <tr key={c.id}>
                    <td className="fort">{c.nom}</td>
                    <td>{c.compte.nom}</td>
                    <td>
                      <Diffusion etat={c.etat} />
                    </td>
                    <td>{dateFr(dateCampagne(c))}</td>
                    <td className="num">{dollars === null ? <span className="sous">—</span> : usd(dollars)}</td>
                    <td className="num fort">{budget ? <span className="sous">{budget}</span> : facture === null ? <span className="sous">—</span> : usd(facture)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>
                    {lignes.length} campagne{lignes.length > 1 ? 's' : ''}
                  </td>
                  <td />
                  <td />
                  <td />
                  <td className="num">{connues ? usd(totalDollars) : <span className="sous">—</span>}</td>
                  <td className="num fort">{connues ? usd(totalFacture) : <span className="sous">—</span>}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ))}
    </>
  )
}
