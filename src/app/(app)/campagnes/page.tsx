import type { Metadata } from 'next'
import Link from 'next/link'
import { Chiffres, Diffusion, EnTetesChiffres } from '@/components/meta-campagnes'
import { Ecart, EtatEtActions, NomCampagne, Remarque, resultatsDe } from '@/components/plan'
import { Entete, LienBouton, Tuiles, type Chiffre } from '@/components/ui'
import { avancement, joursRestants } from '@/lib/ads'
import { calculerBudget, nomBudget } from '@/lib/budgets'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { listerToutesCampagnes } from '@/lib/donnees'
import { listerCampagnesMeta, type CampagneMeta } from '@/lib/donnees-campagnes-meta'
import { TYPES_CLIENT, libelle } from '@/lib/espace'
import { nombre } from '@/lib/format'
import { enDollars, finPassee, objectifMeta } from '@/lib/meta-libelles'

export const metadata: Metadata = { title: 'Toutes les campagnes' }

const VUES: [string, string][] = [
  ['', 'Tout'],
  ['retard', 'En retard'],
  ['alancer', 'À lancer'],
  ['encours', 'En cours'],
  ['pause', 'En pause'],
  ['terminee', 'Terminées'],
]

// Les campagnes lues chez Meta : celles qui ont dépensé d'abord, puis le choix de tout voir.
const VUES_META: [string, string][] = [
  ['', 'Avec dépense'],
  ['diffusion', 'En diffusion'],
  ['tout', 'Tout'],
]

// Mon tableau de bord Ads : toutes les campagnes de tous mes clients, les retards en haut et en rouge.
export default async function ToutesLesCampagnes({ searchParams }: { searchParams: Promise<{ vue?: string | string[]; meta?: string | string[] }> }) {
  const { vue: demandee, meta: demandeeMeta } = await searchParams
  const [campagnes, surMeta] = await Promise.all([listerToutesCampagnes(), listerCampagnesMeta()])
  const jour = aujourdhui()
  const vue = VUES.some(([v]) => v === demandee) ? (demandee as string) : ''
  const lignes = campagnes.map((c) => ({ ...c, suivi: avancement(c) }))
  const dans = (v: string) => lignes.filter((l) => (v === '' ? true : v === 'retard' ? l.suivi.retard : l.etat === v))
  // Les retards en premier, puis en cours, à lancer, en pause, terminées.
  const rang = (l: (typeof lignes)[number]) => (l.suivi.retard ? 0 : { encours: 1, alancer: 2, pause: 3, terminee: 4 }[l.etat])
  const affichees = dans(vue).sort((a, b) => rang(a) - rang(b))
  const enCours = lignes.filter((l) => l.etat === 'encours')

  // Budgets ouverts consommés à plus de 80 % : ce que leurs campagnes ont dépensé sur leur vrai budget pub.
  const budgets = new Map(lignes.map((l) => [l.budget.id, l.budget]))
  const pleins = [...budgets.values()].filter((b) => {
    if (b.etat !== 'ouvert') return false
    const { dollars } = calculerBudget({ budget: b.budget, commission_pct: b.commission_pct, part_pct: b.part_pct, taux: b.taux, transaction_pct: b.transaction_pct })
    const depense = lignes.filter((l) => l.budget.id === b.id).reduce((s, l) => s + l.suivi.depense, 0)
    return dollars > 0 && depense / dollars >= 0.8
  })
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

  const chiffres: Chiffre[] = [
    { label: 'Campagnes en cours', valeur: String(enCours.length), note: enCours.length ? `Chez ${pluriel(new Set(enCours.map((l) => l.budget.client_id)).size, 'client')}` : 'Aucune campagne en cours' },
    dans('retard').length
      ? { label: 'En retard', valeur: String(dans('retard').length), note: 'Le résultat avance moins vite que le budget', ton: 'alerte', icone: 'alerte' }
      : { label: 'En retard', valeur: '0', note: 'Aucune campagne en retard' },
    { label: 'Budgets à plus de 80 %', valeur: String(pleins.length), note: pleins.length ? pleins.map((b) => nomBudget(b)).join(', ') : 'Aucun budget presque consommé' },
  ]

  return (
    <>
      <Entete
        titre="Toutes les campagnes"
        sous="Les campagnes de tous tes clients."
        actions={
          <LienBouton href="/campagnes/import" icone="televerser">
            Importer des résultats
          </LienBouton>
        }
      />
      <Tuiles chiffres={chiffres} />
      {lignes.length === 0 ? (
        <div className="bloc vide">
          <p>Aucune campagne pour l’instant. Elles se créent dans le plan média d’un budget, depuis la fiche d’un client.</p>
          <LienBouton href="/clients">Ouvrir les clients</LienBouton>
        </div>
      ) : (
        <>
          <nav className="onglets controle" aria-label="Filtrer par état">
            {VUES.map(([v, label]) => (
              <Link key={v} href={v ? `/campagnes?vue=${v}` : '/campagnes'} aria-current={vue === v ? 'true' : undefined}>
                {label}
                <span>{dans(v).length}</span>
              </Link>
            ))}
          </nav>
          {affichees.length === 0 ? (
            <p className="sous">Aucune campagne ne correspond.</p>
          ) : (
            <div className="tableau bloc">
              <table style={{ minWidth: 1100 }}>
                <thead>
                  <tr>
                    <th scope="col">Client</th>
                    <th scope="col">Campagne</th>
                    <th scope="col">État</th>
                    <th scope="col">Date de début</th>
                    <th scope="col">Date de fin</th>
                    <th scope="col" className="num">
                      Budget consommé
                    </th>
                    <th scope="col" className="num">
                      Objectif calculé
                    </th>
                    <th scope="col" className="num">
                      Résultat
                    </th>
                    <th scope="col" className="num">
                      Écart
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {affichees.map((l) => {
                    const restants = l.fin ? joursRestants(l.fin, jour) : null
                    return (
                      <tr key={l.id}>
                        <td>
                          <div className="deux-lignes">
                            <Link href={`/clients/${l.budget.client_id}`} className="fort" style={{ color: 'inherit' }}>
                              {l.client_nom}
                            </Link>
                            <span className="petit">{libelle(TYPES_CLIENT, l.client_type)}</span>
                          </div>
                        </td>
                        <td>
                          <Link href={`/clients/${l.budget.client_id}/budgets/${l.budget.id}`} style={{ color: 'inherit' }}>
                            <NomCampagne nom={l.nom} />
                          </Link>
                        </td>
                        <td>
                          <EtatEtActions campagne={l} />
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{l.debut ? dateFr(l.debut) : <span className="sous">À fixer</span>}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {l.fin ? (
                            <div className="deux-lignes">
                              <span>{dateFr(l.fin)}</span>
                              {(l.etat === 'encours' || l.etat === 'pause') && restants !== null && (
                                <span className="petit">{restants >= 0 ? `${pluriel(restants, 'jour')} ${restants > 1 ? 'restants' : 'restant'}` : `Date prévue dépassée de ${pluriel(-restants, 'jour')}`}</span>
                              )}
                            </div>
                          ) : (
                            <span className="sous">À fixer</span>
                          )}
                        </td>
                        <td className="num">{l.etat === 'alancer' ? <span className="sous">—</span> : `${l.suivi.partBudget} %`}</td>
                        <td className="num">
                          <div className="deux-lignes">
                            <span className="fort">{nombre(l.objectif_calcule)}</span>
                            <span className="petit">{resultatsDe(l)}</span>
                          </div>
                        </td>
                        <td className="num">
                          {l.etat === 'alancer' ? (
                            <span className="sous">—</span>
                          ) : (
                            <div className="deux-lignes">
                              <span className="fort">{nombre(l.suivi.resultat)}</span>
                              <span className="petit">{resultatsDe(l)}</span>
                            </div>
                          )}
                        </td>
                        <td className="num">{l.etat === 'alancer' ? <span className="sous">—</span> : <Ecart resultat={l.suivi.resultat} objectif={l.objectif_calcule} retard={l.suivi.retard} />}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <SurMeta campagnes={surMeta} vue={VUES_META.some(([v]) => v === demandeeMeta) ? (demandeeMeta as string) : ''} vuePlan={vue} />
      <Remarque>En rouge : le résultat avance moins vite que le budget. Ces campagnes sont en haut de la liste.</Remarque>
      <Remarque>La date de fin est une date prévue. Une campagne ne s’arrête pas toute seule : c’est toi qui l’arrêtes.</Remarque>
      <Remarque>Les résultats se mettent à jour avec « Importer des résultats ».</Remarque>
    </>
  )
}

// Les campagnes des comptes de Meta que Rubis lit, avec leurs chiffres cumulés depuis leur lancement.
function SurMeta({ campagnes, vue, vuePlan }: { campagnes: CampagneMeta[]; vue: string; vuePlan: string }) {
  if (campagnes.length === 0) return null
  const dans = (v: string) => campagnes.filter((c) => (v === 'tout' ? true : v === 'diffusion' ? c.diffuse : (c.totaux?.depense ?? 0) > 0))
  const affichees = dans(vue)
  const jour = aujourdhui()
  const adresse = (v: string) => {
    const p = new URLSearchParams()
    if (vuePlan) p.set('vue', vuePlan)
    if (v) p.set('meta', v)
    const suite = p.toString()
    return `/campagnes${suite ? `?${suite}` : ''}#meta`
  }
  const comptes = new Map(campagnes.map((c) => [c.compte.id, c.compte]))
  // Le total dépensé ne se dit en dollars que si chaque campagne affichée a sa conversion.
  const dollarsDe = (c: CampagneMeta) => (c.compte.devise === 'USD' ? (c.totaux?.depense ?? 0) : c.totaux?.dollars)
  const enDollarsPartout = affichees.every((c) => !c.totaux || c.totaux.depense === 0 || dollarsDe(c) != null)
  const total = affichees.reduce((s, c) => s + (dollarsDe(c) ?? 0), 0)
  const sansTaux = affichees.some((c) => c.compte.devise !== 'USD' && c.totaux && c.totaux.depense > 0 && c.totaux.dollars === null)
  return (
    <section className="pile" id="meta">
      <div className="ligne entre">
        <h2>Sur Meta</h2>
        <span className="sous">
          {affichees.length} campagne{affichees.length > 1 ? 's' : ''}
          {enDollarsPartout && total > 0 ? `, ${enDollars(total)} dépensés` : ''}
        </span>
      </div>
      <p className="sous">
        Les campagnes des comptes que Rubis lit, avec leurs chiffres depuis leur lancement. Ouvre une campagne pour voir ses ad sets et ses pubs, et pour la relier à la campagne d’un bon de commande.
      </p>
      {sansTaux ? (
        <p className="sous">Les taux du jour de certaines devises ne sont pas encore tous chargés : ces dépenses restent dans leur devise. Rubis les charge tout seul, à chaque lecture.</p>
      ) : (
        [...comptes.values()].some((c) => c.devise !== 'USD') && <p className="sous">Les dépenses qui ne sont pas en dollars sont converties jour par jour, au taux du marché de chaque jour : un jour passé ne bouge plus.</p>
      )}
      <nav className="onglets controle" aria-label="Filtrer les campagnes de Meta">
        {VUES_META.map(([v, label]) => (
          <Link key={v} href={adresse(v)} aria-current={vue === v ? 'true' : undefined} scroll={false}>
            {label}
            <span>{dans(v).length}</span>
          </Link>
        ))}
      </nav>
      {affichees.length === 0 ? (
        <p className="sous">Aucune campagne ne correspond.</p>
      ) : (
        <div className="tableau bloc">
          <table style={{ minWidth: 1280 }}>
            <thead>
              <tr>
                <th scope="col">Campagne</th>
                <th scope="col">Diffusion</th>
                <EnTetesChiffres />
                <th scope="col">Bon de commande</th>
              </tr>
            </thead>
            <tbody>
              {affichees.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="deux-lignes">
                      <Link href={`/campagnes/meta/${c.id}`} className="fort" style={{ color: 'inherit' }}>
                        {c.nom || 'Campagne sans nom'}
                      </Link>
                      <span className="petit">{[objectifMeta(c.objectif), comptes.size > 1 ? c.compte.nom || c.compte.id : ''].filter(Boolean).join(' · ')}</span>
                    </div>
                  </td>
                  <td>
                    <Diffusion etat={c.etat} finie={finPassee(c.fin, jour)} muette={!c.diffuse} />
                  </td>
                  <Chiffres totaux={c.totaux} devise={c.compte.devise} />
                  <td>
                    {c.plan ? (
                      <div className="deux-lignes">
                        <Link href={`/clients/${c.plan.client_id}/budgets/${c.plan.budget_id}`} style={{ color: 'inherit' }}>
                          {c.plan.client_nom}
                        </Link>
                        <span className="petit">{c.plan.budget_nom}</span>
                      </div>
                    ) : (
                      <span className="sous">Pas reliée</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
