import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Pastille } from '@/components/pastilles'
import { NomCampagne, Remarque, compteDe, resultatsDe } from '@/components/plan'
import { Entete, LienBouton, Tuiles, type Chiffre } from '@/components/ui'
import { avancement, ecrireCout, trouverObjectif } from '@/lib/ads'
import { ETATS_BUDGET, calculerBudget, direNumeros, nomBudget, partDe } from '@/lib/budgets'
import { dateFr } from '@/lib/calculs'
import { lireBudget, lireClient, lireFacturesDuBudget, listerAugmentations, listerCampagnes, listerComptesPub } from '@/lib/donnees'
import { da, nombre, taux, usd } from '@/lib/format'

export const metadata: Metadata = { title: 'Rentabilité' }

// Rentabilité d'un budget (bon de commande ou budget payé d'avance), pour moi seul : prix client, vrai budget pub,
// part gardée, commission, marge prévue, puis les campagnes en vrais chiffres.
export default async function Rentabilite({ params }: { params: Promise<{ id: string; budget: string }> }) {
  const { id, budget: budgetId } = await params
  const [client, budget, campagnes, comptes, augmentations] = await Promise.all([
    lireClient(id),
    lireBudget(budgetId),
    listerCampagnes(budgetId),
    listerComptesPub(),
    listerAugmentations(budgetId),
  ])
  if (!client || !budget || budget.client_id !== client.id) notFound()
  // Un bon de commande créé par le client n'a pas de plan tant que je ne l'ai pas accepté.
  if (budget.etat === 'attente' || budget.etat === 'refuse') notFound()
  const avance = budget.genre === 'avance'
  // Payé d'avance : les factures qui ont payé ce budget (un devis peut être payé en plusieurs factures), et le jour du paiement.
  const payees = avance ? await lireFacturesDuBudget(budget.facture_id) : []
  const joursPayes = [...new Set(payees.map((f) => f.payee_le).filter((d): d is string => Boolean(d)))]
  const c = calculerBudget({ budget: budget.budget, commission_pct: budget.commission_pct, part_pct: budget.part_pct, taux: budget.taux, transaction_pct: budget.transaction_pct })
  const lignes = campagnes.map((x) => ({ ...x, suivi: avancement(x), compte: compteDe(comptes, x.compte_id) }))
  const depense = Math.round(lignes.reduce((s, l) => s + l.suivi.depense, 0) * 100) / 100
  const depenseDa = Math.round(depense * c.toutCompris)
  const consomme = c.dollars > 0 ? Math.round((depense / c.dollars) * 100) : 0
  const reste = Math.round((c.dollars - depense) * 100) / 100
  const utilises = comptes.filter((x) => lignes.some((l) => l.compte_id === x.id))

  const chiffres: Chiffre[] = [
    { label: 'Ta marge prévue', valeur: da(c.marge), note: `${partDe(c.marge, c.total)} du prix des Ads` },
    { label: 'Vraie dépense', valeur: da(depenseDa), note: `${usd(depense)}, soit ${consomme} % du vrai budget pub` },
    { label: 'Budget pub restant', valeur: usd(reste), note: `sur ${usd(c.dollars)}` },
  ]

  // Ce que dit chaque campagne : objectif dépassé, dans les temps, ou en retard.
  const constat = (l: (typeof lignes)[number]) => {
    if (l.etat === 'alancer') return 'Pas encore lancée'
    if (l.objectif_calcule <= 0) return '—'
    if (l.suivi.depasse) {
      // « Dépassé de +0 % » ne dit rien : à moins d'un demi-point, l'objectif est atteint.
      const plus = Math.round((l.suivi.resultat / l.objectif_calcule - 1) * 100)
      return plus > 0 ? `Objectif dépassé de +${plus} %` : 'Objectif atteint'
    }
    if (l.suivi.retard) return `${l.suivi.partObjectif} % de l’objectif pour ${l.suivi.partBudget} % du budget`
    // Une campagne terminée sous son objectif n'est plus « dans les temps » : elle dit où elle s'est arrêtée.
    if (l.etat === 'terminee') return `${l.suivi.partObjectif} % de l’objectif`
    return `Dans les temps, ${l.suivi.partObjectif} % de l’objectif`
  }
  // Pour une campagne en retard : au coût réel, combien de résultats manqueront, et ce qu'il faudrait ajouter.
  const alertes = lignes.flatMap((l) => {
    const o = trouverObjectif(l.objectif)
    if (!l.suivi.retard || l.suivi.resultat <= 0 || l.suivi.depense <= 0 || !o) return []
    const reel = l.cpm ? (l.suivi.depense / l.suivi.resultat) * 1000 : l.suivi.depense / l.suivi.resultat
    const prevus = l.cpm ? Math.floor(l.budget_usd / reel) * 1000 : Math.round(l.budget_usd / reel)
    const manque = l.objectif_calcule - prevus
    if (manque <= 0) return []
    const enPlus = Math.ceil(l.cpm ? (manque / 1000) * reel : manque * reel)
    return [
      `${l.objectif}${l.compte ? `, ${l.compte.nom}` : ''} : au coût actuel (${l.cpm ? `CPM ${ecrireCout(reel)} $` : `${ecrireCout(reel)} $ par ${o.par}`}), il manquera environ ${nombre(manque)} ${o.resultats}. Il faudra environ ${nombre(enPlus)} $ de plus, pris sur ta part gardée.`,
    ]
  })

  return (
    <>
      <Entete
        retour={{ href: `/clients/${client.id}/budgets/${budget.id}`, label: 'Plan média' }}
        titre={`Rentabilité de ${nomBudget(budget)}`}
        etiquette={
          <Pastille genre={budget.etat === 'ouvert' ? 'ok' : 'discret'} icone={budget.etat === 'ouvert' ? 'coche' : 'horloge'}>
            {ETATS_BUDGET[budget.etat]}
          </Pastille>
        }
        sous={`${client.nom}, du ${dateFr(budget.date)}. Visible par toi seul.`}
        actions={
          !avance && budget.etat === 'ouvert' ? (
            <LienBouton href={`/plan/augmenter?budget=${budget.id}`} icone="plus">
              Augmenter le budget
            </LienBouton>
          ) : undefined
        }
      />
      <Tuiles chiffres={chiffres} />
      {consomme >= 80 && (
        <p className="remarque attention" style={{ fontWeight: 600 }}>
          Ce {avance ? 'budget' : 'bon de commande'} est consommé à {consomme}&nbsp;%.
        </p>
      )}
      <section className="pile">
        <h2>Rentabilité</h2>
        <div className="tableau bloc">
          <table style={{ minWidth: 620 }}>
            <thead>
              <tr>
                <th scope="col">Ligne</th>
                <th scope="col" className="num">
                  Montant
                </th>
                <th scope="col" className="num">
                  Part du prix client
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="fort">Prix payé par le client pour les Ads</td>
                <td className="num">{da(c.total)}</td>
                <td className="num">100&nbsp;%</td>
              </tr>
              <tr>
                <td>Vrai budget pub</td>
                <td className="num">
                  {da(c.vrai)}, soit {usd(c.dollars)}
                </td>
                <td className="num">{partDe(c.vrai, c.total)}</td>
              </tr>
              <tr>
                <td>Part gardée</td>
                <td className="num">{da(c.garde)}</td>
                <td className="num">{partDe(c.garde, c.total)}</td>
              </tr>
              <tr>
                <td>Commission {taux(budget.commission_pct)}&nbsp;%</td>
                <td className="num">{da(c.commission)}</td>
                <td className="num">{partDe(c.commission, c.total)}</td>
              </tr>
              <tr>
                <td className="fort">Ta marge prévue</td>
                <td className="num" style={{ fontWeight: 700 }}>
                  {da(c.marge)}
                </td>
                <td className="num" style={{ fontWeight: 700 }}>
                  {partDe(c.marge, c.total)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <Remarque>
          {avance
            ? 'Ce budget est payé d’avance : tu n’avances rien.'
            : `Tu as avancé ${da(depenseDa)} : avec un bon de commande, le client paie quand le budget est consommé.`}
        </Remarque>
        {payees.length > 0 && (
          <Remarque>
            {joursPayes.length === 1
              ? `Payé par le client le ${dateFr(joursPayes[0])} : ${direNumeros(payees.map((f) => f.numero))}.`
              : `Payé par le client : ${direNumeros(payees.map((f) => (f.payee_le ? `${f.numero} le ${dateFr(f.payee_le)}` : f.numero)))}.`}
          </Remarque>
        )}
        {!avance && <Remarque>Le budget d’un bon de commande ne baisse jamais : tu peux l’augmenter, ou en créer un nouveau.</Remarque>}
        {augmentations.length > 0 && (
          <dl className="coordonnees">
            {augmentations.map((a) => (
              <div key={a.id}>
                <dt>Augmenté le {dateFr(a.date)}</dt>
                <dd>
                  {da(a.ancien)} → {da(a.nouveau)}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <section className="pile">
        <div className="ligne entre">
          <h2>Campagnes, en vrais chiffres</h2>
          <span className="sous">
            Dépensé : {usd(depense)} sur {usd(c.dollars)}
          </span>
        </div>
        {lignes.length === 0 ? (
          <p className="sous">Aucune campagne pour l’instant.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 1000 }}>
              <thead>
                <tr>
                  <th scope="col">Compte</th>
                  <th scope="col">Campagne</th>
                  <th scope="col" className="num">
                    Budget pub
                  </th>
                  <th scope="col" className="num">
                    Dépensé
                  </th>
                  <th scope="col" className="num">
                    Objectif calculé
                  </th>
                  <th scope="col" className="num">
                    Résultat
                  </th>
                  <th scope="col">État</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div className="deux-lignes">
                        <span className="fort">{l.compte?.nom ?? '—'}</span>
                        <span className="petit">{l.compte?.devise}</span>
                      </div>
                    </td>
                    <td>
                      <div className="deux-lignes">
                        <NomCampagne nom={l.nom} />
                        <span className="petit">{[l.nom_plateforme, l.objectif].filter(Boolean).join(' · ')}</span>
                      </div>
                    </td>
                    <td className="num">{usd(l.budget_usd)}</td>
                    <td className="num">
                      <div className="deux-lignes">
                        <span className="fort">{usd(l.suivi.depense)}</span>
                        <span className="petit">{l.suivi.partBudget}&nbsp;% du budget</span>
                      </div>
                    </td>
                    <td className="num">
                      {l.objectif_calcule > 0 ? (
                        <div className="deux-lignes">
                          <span>{nombre(l.objectif_calcule)}</span>
                          <span className="petit">{resultatsDe(l)}</span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="num">
                      <div className="deux-lignes">
                        <span className="fort">{nombre(l.suivi.resultat)}</span>
                        <span className="petit">{resultatsDe(l)}</span>
                      </div>
                    </td>
                    <td style={l.suivi.depasse ? { color: 'var(--vert)', fontWeight: 600 } : l.suivi.retard ? { color: 'var(--sombre)', fontWeight: 600 } : undefined}>{constat(l)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {alertes.map((a) => (
          <p key={a} className="remarque attention">
            {a}
          </p>
        ))}
      </section>

      <section className="pile">
        <h2>Taux de ce {avance ? 'budget' : 'bon de commande'}</h2>
        <dl className="coordonnees">
          {utilises.map((x) => (
            <div key={x.id}>
              <dt>
                {x.nom}, {x.devise}
              </dt>
              <dd>{x.taux_dollar ? `${taux(x.taux_dollar)} ${x.devise} pour 1 $` : 'En dollars'}</dd>
            </div>
          ))}
          <div>
            <dt>Dollar vers DA, ton taux tout compris</dt>
            <dd>{taux(c.toutCompris)}&nbsp;DA</dd>
          </div>
        </dl>
        <Remarque>Ton taux du dollar est figé {avance ? 'à l’ajout du budget' : 'au bon de commande'}. Les autres devises passent par le dollar, avec le taux de chaque compte.</Remarque>
      </section>
    </>
  )
}
