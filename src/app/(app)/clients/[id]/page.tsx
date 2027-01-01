import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Pastille } from '@/components/pastilles'
import { Remarque } from '@/components/plan'
import { AccesEtTracking } from '@/components/AccesClients'
import { EspaceClient } from '@/components/EspaceClient'
import { TableEquipe } from '@/components/Equipe'
import { DossierDriveClient } from '@/components/DossierDriveClient'
import { CorpsMediaBuying, type ParamsBuying } from '@/app/(app)/media-buying/corps'
import { CorpsAbonnements } from '@/app/(app)/abonnements/corps'
import { CorpsDevis } from '@/app/(app)/devis/corps'
import { CorpsFactures } from '@/app/(app)/factures/corps'
import { CadreVueClient } from '@/components/CadreVueClient'
import { OngletRapport } from '@/components/OngletRapport'
import { OngletProjets } from '@/components/OngletProjets'
import { lireConnexionGoogle, origineSite } from '@/lib/donnees-drive'
import { listerTransferts } from '@/lib/donnees-transferts'
import { lienBudgetAOuvrir, listerBudgetsAOuvrir, restesDesBudgets } from '@/lib/donnees-budgets-ads'
import { listerEncaissementsAE } from '@/lib/donnees-encaissements'
import { MOYENS_AE, cartesMoyens, dansPeriode } from '@/lib/encaissements'
import { paramsPeriode, periodeDe } from '@/lib/periodes'
import { utilisateur } from '@/lib/supabase/server'
import { Entete, Icone, LienBouton, Tuiles, type Chiffre } from '@/components/ui'
import { ETATS_BUDGET, calculerBudget, nomBudget } from '@/lib/budgets'
import { aujourdhui, dateFr, etatFacture, jourDe, joursEntre } from '@/lib/calculs'
import { INDICATEURS_CLIENT, lireCaches } from '@/lib/colonnes-client'
import { estIdentifiant, lireClient, lireEspace, lireFaitPar, lireProjectManagers, listerAbonnements, listerAcces, listerBudgets, listerClientsAgence, listerEquipeAgence, listerFactures, listerGroupes, type MembreAgence } from '@/lib/donnees'
import { BUDGETS_ADS, GESTIONS, PLANS_AGENCE, TYPES_CLIENT, VOIT_ADSETS, estSociete, libelle, pourcent } from '@/lib/espace'
import { da, taux, usd } from '@/lib/format'

export const metadata: Metadata = { title: 'Fiche client' }

const Ligne = ({ label, valeur }: { label: string; valeur: string }) => (
  <div>
    <dt>{label}</dt>
    <dd>{valeur || <span className="sous">Non renseigné</span>}</dd>
  </div>
)

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

// Les encaissements du client par moyen (30/12/2026), sur la période choisie dans l'onglet Factures ; un clic ouvre la liste
// des encaissements filtrée sur ce client et ce moyen.
async function EncaissementsClient({ clientId, sp }: { clientId: string; sp: Record<string, string | string[] | undefined> }) {
  const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
  const periode = periodeDe(un(sp.periode), un(sp.du), un(sp.au))
  const liste = (await listerEncaissementsAE(clientId)).filter((p) => dansPeriode(p.date, periode))
  const suite = periode.cle ? `&${new URLSearchParams(paramsPeriode(periode)).toString()}` : ''
  return <Tuiles chiffres={cartesMoyens(liste, MOYENS_AE, da, (m) => `/factures/paiements?client=${clientId}&mode=${m}${suite}`)} />
}

export default async function FicheClient({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<ParamsBuying> }) {
  const [{ id }, sp, { id: moi }] = await Promise.all([params, searchParams, utilisateur()])
  // « onglet » choisit l'onglet ; « drive » revient de Google Drive ; le reste sert au Media buying de l'onglet Ads.
  const etatDrive = typeof sp.drive === 'string' ? sp.drive : undefined
  const ongletDemande = sp.onglet
  if (!estIdentifiant(id)) notFound()
  // Le client et tout ce qui le concerne, lus en parallèle.
  const [client, brutes, abonnements, groupes, budgets, espace, acces] = await Promise.all([
    lireClient(id),
    listerFactures({ clientId: id, brouillons: true }),
    listerAbonnements(id),
    listerGroupes(),
    listerBudgets(id),
    lireEspace(id),
    listerAcces(id),
  ])
  if (!client) notFound()
  // Budget Ads (audit du 30/12/2026) : les budgets payés dans une facture mais jamais ouverts, et ce qui reste à dépenser.
  const [drive, aOuvrir, restes, transferts] = await Promise.all([
    moi ? lireConnexionGoogle(moi) : Promise.resolve(null),
    client.budget_ads === 'avance' ? listerBudgetsAOuvrir([client.id]) : Promise.resolve([]),
    restesDesBudgets(budgets),
    listerTransferts({ client: client.id }),
  ])
  const groupe = groupes.find((g) => g.id === client.groupe_id)
  // Les projets et les accès d'un groupe sont au nom du groupe (demandé le 01/01/2027) : une de ses sociétés y renvoie.
  if (groupe && !client.en_llc && ongletDemande === 'projets') redirect(`/clients/groupe/${groupe.id}${sp.affichage === 'planning' ? '?onglet=planning&vue=calendrier' : '?onglet=planning&vue=projets'}`)
  if (groupe && !client.en_llc && ongletDemande === 'acces') redirect(`/clients/groupe/${groupe.id}?onglet=acces`)
  const auGroupe = Boolean(groupe) && !client.en_llc
  if (groupe && auGroupe && ongletDemande === 'vue') redirect(`/clients/groupe/${groupe.id}?onglet=vue${typeof sp.cadre === 'string' ? `&cadre=${encodeURIComponent(sp.cadre)}` : ''}`)
  // Une agence partenaire : ses clients, rangés sous elle. Un client d'agence : son agence.
  const [clientsAgence, agence] = await Promise.all([
    client.type === 'agence' ? listerClientsAgence(client.id) : Promise.resolve([]),
    client.agence_id ? lireClient(client.agence_id) : Promise.resolve(null),
  ])

  const jour = aujourdhui()
  const annee = jour.slice(0, 4)
  const factures = brutes.map((f) => ({ ...f, ...etatFacture(f, jour) }))
  // Les brouillons s'affichent dans la liste, mais ne comptent dans aucun total.
  const validees = factures.filter((f) => f.etat !== 'brouillon')
  const deLAnnee = validees.filter((f) => f.date.startsWith(annee))
  const ouvertes = validees.filter((f) => f.reste > 0)
  const enRetard = ouvertes.filter((f) => f.etat === 'retard')
  const reste = ouvertes.reduce((a, f) => a + f.reste, 0)

  const elements = abonnements.flatMap((a) => a.elements.map((e) => ({ ...e, echeance: a.echeance, dans: joursEntre(jour, a.echeance) })))
  const echeancesEnRetard = abonnements.filter((a) => a.echeance < jour).length
  const prix = elements.reduce((a, e) => a + (e.prix_da ?? 0), 0)

  const chiffres: Chiffre[] = [
    {
      label: `Facturé en ${annee}`,
      valeur: da(deLAnnee.reduce((a, f) => a + f.total, 0)),
      note: deLAnnee.length ? pluriel(deLAnnee.length, 'facture') : 'Aucune facture cette année',
    },
    enRetard.length
      ? { label: 'Reste à payer', valeur: da(reste), note: `${pluriel(enRetard.length, 'facture')} en retard`, ton: 'alerte', icone: 'alerte' }
      : { label: 'Reste à payer', valeur: da(reste), note: ouvertes.length ? `${pluriel(ouvertes.length, 'facture')} en attente` : 'Aucune facture en attente' },
    {
      label: 'Abonnements par an',
      valeur: da(prix),
      note: elements.length
        ? `${pluriel(elements.length, 'élément')}${echeancesEnRetard ? `, dont ${pluriel(echeancesEnRetard, 'échéance')} en retard` : ''}`
        : 'Aucun abonnement annuel',
    },
  ]

  // Les budgets Ads du client : ses bons de commande ou ses budgets payés d'avance, et leur plan média.
  const sectionBudgets = (
  <section className="pile">
    <div className="ligne entre">
      <h2>Budget Ads</h2>
      {client.budget_ads !== 'compte_client' && (
        <LienBouton href={`/clients/${client.id}/budget`} icone="plus">
          {client.budget_ads === 'bc' ? 'Nouveau bon de commande' : 'Ajouter un budget payé d’avance'}
        </LienBouton>
      )}
    </div>
    {aOuvrir.map((a) => (
      <div key={a.facture_id} className="remarque attention ligne entre" style={{ flexWrap: 'wrap', gap: 12 }}>
        <span className="ligne" style={{ gap: 8 }}>
          <Icone nom="alerte" taille={16} />
          <span>
            Budget ads à ouvrir : {a.factures.join(' et ')}, devis {a.devis_numero}, {da(a.budget)}
            {a.commission_pct !== null ? ` + commission ${taux(a.commission_pct)} %` : ''}
          </span>
        </span>
        <LienBouton href={lienBudgetAOuvrir(a)} genre="principal" icone="plus">
          Ouvrir le budget
        </LienBouton>
      </div>
    ))}
    {client.budget_ads === 'compte_client' ? (
      <p className="sous">Ce client paie la pub sur son propre compte : pas de bon de commande ni de budget vendu.</p>
    ) : budgets.length === 0 ? (
      <p className="sous">
        {client.budget_ads === 'bc'
          ? 'Aucun bon de commande pour ce client pour l’instant.'
          : 'Aucun budget pour ce client pour l’instant. Tu l’ajoutes après le paiement de sa facture d’avance.'}
      </p>
    ) : (
      <div className="tableau bloc">
        <table style={{ minWidth: 1020 }}>
          <thead>
            <tr>
              <th scope="col">Budget</th>
              <th scope="col">Date</th>
              <th scope="col" className="num">
                Budget vendu
              </th>
              <th scope="col" className="num">
                Commission
              </th>
              <th scope="col" className="num">
                Total client
              </th>
              <th scope="col" className="num">
                Vrai budget pub
              </th>
              <th scope="col" className="num">
                Reste à dépenser
              </th>
              <th scope="col">État</th>
              <th scope="col">Plan média</th>
            </tr>
          </thead>
          <tbody>
            {budgets.map((b) => {
              const c = calculerBudget({ budget: b.budget, commission_pct: b.commission_pct, part_pct: b.part_pct, taux: b.taux, transaction_pct: b.transaction_pct })
              // Un bon de commande créé par le client n'a pas encore mes leviers : ni commission, ni total, ni vrai budget.
              const sansLeviers = b.etat === 'attente' || b.etat === 'refuse'
              return (
                <tr key={b.id}>
                  <td>
                    <div className="deux-lignes">
                      {sansLeviers ? (
                        <span className="fort">{nomBudget(b)}</span>
                      ) : (
                        <Link href={`/clients/${client.id}/budgets/${b.id}`} className="fort">
                          {nomBudget(b)}
                        </Link>
                      )}
                      <span className="petit">{b.cree_par_client ? 'Bon de commande, créé par le client' : b.genre === 'bc' ? 'Bon de commande' : 'Payé d’avance'}</span>
                    </div>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{dateFr(b.date)}</td>
                  <td className="num">{da(b.budget)}</td>
                  <td className="num">
                    {sansLeviers ? (
                      <span className="sous">—</span>
                    ) : (
                      <div className="deux-lignes">
                        <span>{da(c.commission)}</span>
                        <span className="petit">{taux(b.commission_pct)}&nbsp;%</span>
                      </div>
                    )}
                  </td>
                  <td className="num" style={{ fontWeight: 700 }}>
                    {sansLeviers ? <span className="sous">—</span> : da(c.total)}
                  </td>
                  <td className="num">
                    {sansLeviers ? (
                      <span className="sous">—</span>
                    ) : (
                      <div className="deux-lignes">
                        <span>{usd(c.dollars)}</span>
                        <span className="petit">
                          {da(c.vrai)}, à {taux(c.toutCompris)}&nbsp;DA
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="num">
                    {restes.get(b.id) ? (
                      <div className="deux-lignes">
                        <span className="fort">{usd(restes.get(b.id)?.aDepenser ?? 0)}</span>
                        <span className="petit">{usd(restes.get(b.id)?.depense ?? 0)} dépensés</span>
                      </div>
                    ) : (
                      <span className="sous">—</span>
                    )}
                  </td>
                  <td>
                    <Pastille genre={b.etat === 'ouvert' ? 'ok' : b.etat === 'attente' ? 'attention' : 'discret'} icone={b.etat === 'ouvert' || b.etat === 'termine' ? 'coche' : b.etat === 'attente' ? 'horloge' : 'croix'}>
                      {ETATS_BUDGET[b.etat]}
                    </Pastille>
                  </td>
                  <td>
                    <div className="ligne" style={{ gap: 12, flexWrap: 'nowrap' }}>
                      {b.etat === 'attente' ? (
                        <Link href={`/plan/accepter?budget=${b.id}`} className="lien fort">
                          Accepter ou refuser
                        </Link>
                      ) : b.etat === 'refuse' ? (
                        <span className="petit" style={{ overflowWrap: 'anywhere' }}>
                          {b.refus_motif}
                        </span>
                      ) : (
                        <Link href={`/clients/${client.id}/budgets/${b.id}`} className="lien fort">
                          Ouvrir
                        </Link>
                      )}
                      {b.etat === 'termine' && (
                        <Link href={`/clients/${client.id}/budgets/${b.id}/bilan`} className="lien fort">
                          Bilan
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    )}
  </section>
  )

  // Le client d'une agence : il ne voit pas Rubis. Ses accès, ses bons de commande et son plan média se gèrent ici ;
  // ses factures, ses devis et ses réglages sont ceux de son agence.
  if (client.agence_id) {
    return (
      <>
        <Entete
          retour={{ href: `/clients/${client.agence_id}`, label: agence?.nom ?? 'Agence' }}
          titre={client.nom}
          etiquette={
            <Pastille genre="neutre" icone="clients">
              Client d’agence
            </Pastille>
          }
          sous={`Client de ${agence?.nom ?? 'son agence'}, ajouté ${client.ajoute_par_agence ? 'par l’agence' : 'par toi'} le ${dateFr(jourDe(client.created_at))}.`}
          actions={
            <>
              <LienBouton href={`/clients/${client.id}/renommer`} icone="crayon">
                Renommer
              </LienBouton>
              {budgets.length === 0 && (
                <LienBouton href={`/clients/${client.id}/retirer`} icone="corbeille">
                  Retirer
                </LienBouton>
              )}
            </>
          }
        />
        <EspaceClient client={client} espace={null} acces={acces} agence={agence?.nom ?? 'L’agence'} />
        {sectionBudgets}
        <Remarque>Ses réglages sont ceux de {agence?.nom ?? 'son agence'} : budget Ads, ce qu’elle crée dans son plan média, ce qu’elle voit de ses ad sets. Ses factures vont à l’agence.</Remarque>
        <Remarque>Un client qui a un bon de commande ou une campagne ne se retire pas : son historique reste.</Remarque>
      </>
    )
  }

  // Une agence partenaire : ses clients, avec les chiffres que l'agence voit dans son espace, à son prix.
  const dispoAgence = clientsAgence.reduce((t, c) => t + (c.disponible ?? 0), 0)
  const activesAgence = clientsAgence.reduce((t, c) => t + c.actives, 0)
  const chiffresAgence: Chiffre[] = [
    { label: 'Clients de l’agence', valeur: String(clientsAgence.length), note: `${clientsAgence.filter((c) => c.actives).length} avec des campagnes actives` },
    { label: 'Budget disponible', valeur: da(dispoAgence), note: 'Sur leurs bons de commande en cours' },
    { label: 'Campagnes actives', valeur: String(activesAgence), note: 'Tous ses clients réunis' },
  ]
  const ETAT_BC: Record<string, string> = { ouvert: 'en cours', attente: 'à accepter', termine: 'terminé', refuse: 'refusé' }
  // L'équipe d'une agence (maquette validée le 27/12/2026) : ses project managers (rien tant que la base n'a pas l'équipe),
  // le project manager de chacun de ses clients (rien : le propriétaire) et qui a fait chaque bon de commande dans son espace.
  const [equipe, pms, faitPar]: [MembreAgence[] | null, Map<string, string | null>, Map<string, string>] =
    client.type === 'agence'
      ? await Promise.all([listerEquipeAgence(client.id), lireProjectManagers(client.id), lireFaitPar(clientsAgence.flatMap((c) => c.budgets.map((b) => b.id)))])
      : [null, new Map(), new Map()]
  const proprietaire = (client.contact ?? '').trim() || client.nom
  const nomPm = (clientId: string) => equipe?.find((m) => m.id === pms.get(clientId))?.nom ?? proprietaire

  // La fiche en onglets (maquette validée le 17/12/2026) : le haut reste ; le reste se range par sujet, un onglet à la fois.
  // Une agence a « Ses clients » à la place de « Ads ». Le retour de Google Drive ouvre « Informations », où est le dossier.
  // Projets (maquette validée le 18/12/2026) : le premier onglet ; la fiche s'ouvre toujours sur Ads.
  const onglets: [string, string][] = [
    ...(client.type === 'agence' || auGroupe ? [] : [['projets', 'Projets'] as [string, string]]),
    client.type === 'agence' ? ['clients', 'Ses clients'] : ['ads', 'Ads'],
    ['factures', 'Factures'],
    ['devis', 'Devis'],
    ['abonnements', 'Abonnements'],
    // Ses accès, un par un (maquette validée le 01/01/2027) ; ceux des clients d'une agence sont chez eux.
    ...(client.type === 'agence' || auGroupe ? [] : [['acces', 'Accès et tracking'] as [string, string]]),
    // Sans accès à la plateforme (17/12/2026) : ni espace, ni vue client.
    ...(client.acces === false ? [] : [['espace', 'Espace client'] as [string, string]]),
    // Son espace tel qu'il le voit (pas pour une agence : son espace est celui de ses clients).
    ...(client.type === 'agence' || client.acces === false || auGroupe ? [] : [['vue', 'Vue client'] as [string, string]]),
    // Son rapport, à lui envoyer (maquette validée le 17/12/2026) ; avec l'analyse que je valide, il vaut aussi pour un client
    // qui a son espace (maquette validée le 27/12/2026). Pas pour une agence : ses rapports sont ceux de ses clients.
    ...(client.type !== 'agence' ? [['rapport', 'Rapport'] as [string, string]] : []),
    ['infos', 'Informations'],
  ]
  const demande = typeof ongletDemande === 'string' ? ongletDemande : ''
  const defaut = client.type === 'agence' ? 'clients' : 'ads'
  const onglet = onglets.some(([cle]) => cle === demande) ? demande : etatDrive ? 'infos' : defaut
  const lienOnglet = (cle: string) => (cle === defaut ? `/clients/${client.id}` : `/clients/${client.id}?onglet=${cle}`)

  return (
    <>
      <Entete
        retour={groupe ? { href: `/clients/groupe/${groupe.id}`, label: groupe.nom } : { href: '/clients', label: 'Clients' }}
        titre={client.nom}
        etiquette={
          client.type === 'agence' ? (
            <Pastille genre="neutre" icone="coche">
              Agence partenaire
            </Pastille>
          ) : undefined
        }
        sous={[client.contact, client.adresse].filter(Boolean).join(', ') || undefined}
        actions={
          <>
            {!client.en_llc && (
              <LienBouton href={`/devis/nouveau?client=${client.id}`} genre="principal" icone="plus">
                Nouveau devis
              </LienBouton>
            )}
            <LienBouton href={`/clients/${client.id}/modifier`} icone="crayon">
              Modifier
            </LienBouton>
            {!client.en_llc && client.type !== 'agence' && (
              <LienBouton href={`/clients/${client.id}/transferer`} icone="cycle">
                Transférer vers la LLC
              </LienBouton>
            )}
          </>
        }
      />
      {client.en_llc && (
        <div className="message ok" role="status" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <Icone nom="cycle" />
          <span>{transferts[0]?.sens === 'vers_llc' ? `Transféré vers la LLC le ${dateFr(transferts[0].le)}.` : 'Transféré vers la LLC.'} Ses factures émises restent ici.</span>
          <Link href={`/llc/clients/${client.en_llc}`} className="fort" style={{ marginLeft: 'auto' }}>
            Ouvrir sa fiche dans la LLC
          </Link>
        </div>
      )}
      <Tuiles chiffres={client.type === 'agence' ? chiffresAgence : chiffres} />
      <nav className="onglets controle" aria-label="Fiche client" style={{ alignSelf: 'flex-start' }}>
        {onglets.map(([cle, nom]) => (
          <Link key={cle} href={lienOnglet(cle)} aria-current={cle === onglet ? 'true' : undefined}>
            {nom}
          </Link>
        ))}
      </nav>

      {onglet === 'clients' && (
        <>
          <section className="pile">
            <div className="ligne entre">
              <h2>Ses clients</h2>
              <span className="sous">Ajoutés par l’agence, dans son espace</span>
            </div>
            {clientsAgence.length === 0 ? (
              <p className="sous">Aucun client pour l’instant. L’agence ajoute ses clients dans son espace.</p>
            ) : (
              <div className="tableau bloc">
                <table style={{ minWidth: 1000 }}>
                  <thead>
                    <tr>
                      <th scope="col">Client</th>
                      <th scope="col">Accès</th>
                      <th scope="col">Bons de commande</th>
                      <th scope="col" className="num">
                        Campagnes
                        <br />
                        actives
                      </th>
                      <th scope="col" className="num">
                        Budget
                        <br />
                        consommé
                      </th>
                      <th scope="col" className="num">
                        Budget
                        <br />
                        disponible
                      </th>
                      <th scope="col" aria-label="Renommer ou retirer" />
                    </tr>
                  </thead>
                  <tbody>
                    {clientsAgence.map((c) => (
                      <tr key={c.client.id}>
                        <td>
                          <div className="deux-lignes">
                            <Link href={`/clients/${c.client.id}`} className="fort">
                              {c.client.nom}
                            </Link>
                            <span className="petit">
                              Ajouté par {c.client.ajoute_par_agence ? 'l’agence' : 'toi'} le {dateFr(jourDe(c.client.created_at))}
                            </span>
                            {equipe && equipe.length > 0 && (
                              <span className="petit">
                                Project manager : {nomPm(c.client.id)}{' '}
                                <Link href={`/clients/${c.client.id}/project-manager`} className="lien-rouge" style={{ marginLeft: 6 }}>
                                  Changer
                                </Link>
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          {c.acces === 'recus' ? (
                            <Pastille genre="ok" icone="coche">
                              Accès reçus
                            </Pastille>
                          ) : (
                            <Pastille genre="discret" icone="crayon">
                              Accès à partager
                            </Pastille>
                          )}
                        </td>
                        <td>
                          {c.budgets.length ? (
                            <div className="pile" style={{ gap: 4 }}>
                              {c.budgets.map((b) => (
                                <span key={b.id} className="deux-lignes">
                                  <span>
                                    <Link href={b.etat === 'attente' ? `/plan/accepter?budget=${b.id}` : `/clients/${c.client.id}/budgets/${b.id}`} className="fort" style={{ whiteSpace: 'nowrap' }}>
                                      {b.nom}
                                    </Link>
                                    <span className="petit">, {ETAT_BC[b.etat]}</span>
                                  </span>
                                  {faitPar.get(b.id) && <span className="petit">Fait par {faitPar.get(b.id)}</span>}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="sous">Aucun</span>
                          )}
                        </td>
                        <td className="num">{c.actives}</td>
                        <td className={c.consomme === null ? 'num sous' : 'num'}>{c.consomme === null ? '—' : da(c.consomme)}</td>
                        <td className={c.disponible === null ? 'num sous' : 'num'} style={c.disponible === null ? undefined : { fontWeight: 600 }}>
                          {c.disponible === null ? '—' : da(c.disponible)}
                        </td>
                        <td>
                          <div className="ligne" style={{ gap: 8, justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                            <LienBouton href={`/clients/${c.client.id}/renommer`} icone="crayon">
                              Renommer
                            </LienBouton>
                            {c.retirable && (
                              <LienBouton href={`/clients/${c.client.id}/retirer`} icone="corbeille">
                                Retirer
                              </LienBouton>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <Remarque>C’est l’agence qui ajoute ses clients, dans son espace. Ils se rangent ici, sous elle : ils ne sont pas dans ta liste « Clients ».</Remarque>
          <Remarque>L’agence peut aussi renommer ou retirer ses clients elle-même, dans son espace.</Remarque>
          <Remarque>Un client qui a un bon de commande ou une campagne ne se retire pas : son historique reste.</Remarque>
          <Remarque>Ses clients finaux ne voient pas Rubis. Les chiffres sont ceux que l’agence voit dans son espace, à son prix.</Remarque>
        </>
      )}
      {onglet === 'projets' && <OngletProjets client={client} sp={sp} />}
      {onglet === 'ads' && (
        <>
          {sectionBudgets}
          <CorpsMediaBuying sp={sp} client={client.id} />
        </>
      )}
      {onglet === 'factures' && (
        <>
          <EncaissementsClient clientId={client.id} sp={sp} />
          <CorpsFactures sp={sp} fiche={client.id} />
        </>
      )}
      {onglet === 'devis' && <CorpsDevis sp={sp} fiche={client.id} />}
      {onglet === 'abonnements' && <CorpsAbonnements sp={sp} fiche={client.id} />}
      {onglet === 'acces' && <AccesEtTracking client={client} origine={await origineSite()} />}
      {onglet === 'espace' && (
        <>
        <section className="pile">
          <h2>Espace client</h2>
          <dl className="coordonnees">
            <Ligne label="Type de client" valeur={libelle(TYPES_CLIENT, client.type)} />
            <Ligne label="Budget Ads" valeur={libelle(BUDGETS_ADS, client.budget_ads)} />
            {client.gestion && (
              <Ligne
                label="Ta gestion"
                valeur={client.gestion === 'pourcentage' && client.gestion_pct !== null ? `${pourcent(client.gestion_pct)} du dépensé` : libelle(GESTIONS, client.gestion)}
              />
            )}
            {client.plan_agence && <Ligne label="Ce qu’elle crée dans son plan média" valeur={libelle(PLANS_AGENCE, client.plan_agence)} />}
            <Ligne label="Ad sets et ads dans son espace" valeur={libelle(VOIT_ADSETS, client.voit_adsets)} />
            <div>
              <dt>Indicateurs dans son espace</dt>
              <dd className="ligne" style={{ gap: 10 }}>
                <span>
                  {INDICATEURS_CLIENT.length - lireCaches(client.indicateurs_caches).length} sur {INDICATEURS_CLIENT.length}
                </span>
                <Link href={`/clients/${client.id}/indicateurs`} className="lien-rouge">
                  Modifier
                </Link>
              </dd>
            </div>
          </dl>
        </section>
          {/* Une agence partenaire a son propre espace, avec ses clients dedans : ici, son invitation seulement. */}
        {!auGroupe && <EspaceClient client={client} espace={espace} acces={acces} invitationSeule />}
          {/* Son équipe (maquette validée le 27/12/2026) : elle se rattache à son espace, une fois l'agence invitée. */}
          {client.type === 'agence' && espace && equipe && (
            <section className="pile">
              <div className="ligne entre">
                <h2>Équipe</h2>
                <LienBouton href={`/clients/${client.id}/equipe/inviter`} icone="plus">
                  Inviter un project manager
                </LienBouton>
              </div>
              <TableEquipe
                proprietaire={{ nom: proprietaire, email: espace.email, invite_le: espace.invite_le, connecte_le: espace.connecte_le, clients: clientsAgence.filter((c) => !pms.get(c.client.id)).length }}
                membres={equipe.map((m) => ({ ...m, clients: clientsAgence.filter((c) => pms.get(c.client.id) === m.id).length }))}
                base={`/clients/${client.id}/equipe`}
              />
            </section>
          )}
        </>
      )}
      {onglet === 'vue' && (
        // « cadre » : une rubrique de son espace à ouvrir dans la vue (le bouton « Vue client » d'un projet : projets/<id>).
        <CadreVueClient
          src={`/apercu/${client.id}/${typeof sp.cadre === 'string' && /^projets(\/[0-9a-f-]{36})?$/i.test(sp.cadre) ? sp.cadre : 'ads'}`}
          titre={`Espace de ${client.nom}`}
        />
      )}
      {onglet === 'rapport' && <OngletRapport client={client} sp={sp} />}
      {onglet === 'infos' && (
        <>
        {transferts.length > 0 && (
          <section className="pile" style={{ gap: 6 }}>
            <h2>Historique</h2>
            {transferts.map((t) => (
              <span key={t.id}>{t.sens === 'vers_llc' ? `Transféré de l’auto-entreprise vers la LLC le ${dateFr(t.le)}` : `Transféré de la LLC vers l’auto-entreprise le ${dateFr(t.le)}`}</span>
            ))}
          </section>
        )}
        <section className="pile">
          <h2>Coordonnées</h2>
          <dl className="coordonnees">
            <Ligne label={estSociete(client) ? 'Raison sociale' : 'Nom'} valeur={client.nom} />
            {groupe && (
              <div>
                <dt>Groupe</dt>
                <dd>
                  <Link href={`/clients/groupe/${groupe.id}`} className="fort">
                    {groupe.nom}
                  </Link>
                </dd>
              </div>
            )}
            <Ligne label="NIF" valeur={client.nif} />
            <Ligne label="NIS" valeur={client.nis} />
            <Ligne label="Registre du commerce" valeur={client.rc} />
            <Ligne label="Article d’imposition" valeur={client.article_imposition} />
            <Ligne label="Contact" valeur={client.contact} />
            <Ligne label="Adresse" valeur={client.adresse} />
            <Ligne label="Téléphone" valeur={client.telephone} />
            <Ligne label="E-mail" valeur={client.email} />
          </dl>
        </section>
        <DossierDriveClient client={client} connecte={Boolean(drive)} etat={etatDrive} />
        </>
      )}
    </>
  )
}
