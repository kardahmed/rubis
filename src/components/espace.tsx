import Link from 'next/link'
import { CREATIFS, LIENS, joursRestants, lienFinal, nomAd, nomAdSet, trouverObjectif, utmAd } from '@/lib/ads'
import { partDe } from '@/lib/budgets'
import { dateFr } from '@/lib/calculs'
import { ETATS_BUDGET_CLIENT, devisExpire, nomBudgetClient, type BudgetClient, type CampagneClient, type DevisClient } from '@/lib/espace-client'
import { da, nombre } from '@/lib/format'
import { Copier } from './Copier'
import { Pastille } from './pastilles'
import { Ecart, NomCampagne } from './plan'

// Morceaux d'affichage de l'espace d'un client. Tout est en dinars, au prix convenu : ni dollars, ni coût, ni compte pub.

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
const resultats = (objectif: string) => trouverObjectif(objectif)?.resultats ?? 'résultats'
const libelle = (liste: [string, string][], code: string) => liste.find(([c]) => c === code)?.[1] ?? code

export function PastilleBudgetClient({ budget }: { budget: Pick<BudgetClient, 'etat' | 'facturee' | 'genre'> }) {
  const genre = budget.etat === 'ouvert' ? 'ok' : budget.etat === 'attente' ? 'attention' : budget.etat === 'refuse' ? 'discret' : 'neutre'
  return (
    <Pastille genre={genre} icone={budget.etat === 'attente' ? 'horloge' : budget.etat === 'refuse' ? 'croix' : 'coche'}>
      {ETATS_BUDGET_CLIENT(budget)}
    </Pastille>
  )
}

// Un devis envoyé attend l'accord du client, tant que l'offre est valable.
export function PastilleDevisClient({ devis, jour }: { devis: Pick<DevisClient, 'statut' | 'valable_jusqu'>; jour: string }) {
  if (devis.statut === 'accepte')
    return (
      <Pastille genre="ok" icone="coche">
        Accepté
      </Pastille>
    )
  if (devis.statut === 'refuse')
    return (
      <Pastille genre="discret" icone="croix">
        Refusé
      </Pastille>
    )
  return devisExpire(devis, jour) ? (
    <Pastille genre="discret" icone="horloge">
      Offre expirée
    </Pastille>
  ) : (
    <Pastille genre="attention" icone="horloge">
      À accepter
    </Pastille>
  )
}

// Pour le client, une campagne pas encore lancée est « En préparation ».
export function PastilleCampagneClient({ etat }: { etat: CampagneClient['etat'] }) {
  const genre = etat === 'encours' ? 'ok' : etat === 'pause' ? 'attention' : etat === 'terminee' ? 'neutre' : 'discret'
  return (
    <Pastille genre={genre} icone={etat === 'encours' || etat === 'terminee' ? 'coche' : 'horloge'}>
      {etat === 'encours' ? 'En cours' : etat === 'pause' ? 'En pause' : etat === 'terminee' ? 'Terminée' : 'En préparation'}
    </Pastille>
  )
}

// Les bons de commande du client : numéro, date, budget, consommé, état.
export function TableBudgetsClient({ budgets }: { budgets: BudgetClient[] }) {
  return (
    <div className="tableau bloc">
      <table style={{ minWidth: 720 }}>
        <thead>
          <tr>
            <th scope="col">Numéro</th>
            <th scope="col">Date</th>
            <th scope="col" className="num">
              Budget
            </th>
            <th scope="col" className="num">
              Consommé
            </th>
            <th scope="col">État</th>
          </tr>
        </thead>
        <tbody>
          {budgets.map((b) => (
            <tr key={b.id}>
              <td>
                <Link href={`/espace/devis/bc/${b.id}`} className="fort">
                  {nomBudgetClient(b)}
                </Link>
              </td>
              <td style={{ whiteSpace: 'nowrap' }}>{dateFr(b.date)}</td>
              <td className="num">{da(b.budget)}</td>
              <td className="num">
                {b.etat === 'attente' || b.etat === 'refuse' ? (
                  <span className="sous">—</span>
                ) : (
                  <div className="deux-lignes">
                    <span>{da(b.consomme)}</span>
                    <span className="petit">{partDe(b.consomme, b.budget) || '0\u00A0%'}</span>
                  </div>
                )}
              </td>
              <td>
                <PastilleBudgetClient budget={b} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Les campagnes du client : état, dates, budget consommé, objectif calculé, résultat, écart. Jamais de rouge ici.
export function TableCampagnesClient({ campagnes, jour, avecBudget = false }: { campagnes: CampagneClient[]; jour: string; avecBudget?: boolean }) {
  return (
    <div className="tableau bloc">
      <table style={{ minWidth: avecBudget ? 1140 : 1040 }}>
        <thead>
          <tr>
            <th scope="col">Campagne</th>
            <th scope="col">État</th>
            <th scope="col">Date de début</th>
            <th scope="col">Date de fin</th>
            {avecBudget && (
              <th scope="col" className="num">
                Budget
              </th>
            )}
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
          {campagnes.map((c) => {
            const restants = c.fin ? joursRestants(c.fin, jour) : null
            const lancee = c.etat !== 'alancer'
            return (
              <tr key={c.id}>
                <td>
                  <div className="deux-lignes">
                    <NomCampagne nom={c.nom} />
                    <span className="petit">{[c.plateforme, c.objectif, c.zone].filter(Boolean).join(', ')}</span>
                  </div>
                </td>
                <td>
                  <PastilleCampagneClient etat={c.etat} />
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>{c.debut ? dateFr(c.debut) : <span className="sous">À fixer</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {c.fin ? (
                    <div className="deux-lignes">
                      <span>{dateFr(c.fin)}</span>
                      {(c.etat === 'encours' || c.etat === 'pause') && restants !== null && restants >= 0 && (
                        <span className="petit">
                          {pluriel(restants, 'jour')} {restants > 1 ? 'restants' : 'restant'}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="sous">À fixer</span>
                  )}
                </td>
                {avecBudget && <td className="num fort">{da(c.budget_da)}</td>}
                <td className="num">
                  {lancee ? (
                    <div className="deux-lignes">
                      <span className="fort">{da(c.consomme_da)}</span>
                      <span className="petit">{partDe(c.consomme_da, c.budget_da) || '0\u00A0%'} de son budget</span>
                    </div>
                  ) : (
                    <div className="deux-lignes">
                      <span className="sous">—</span>
                      <span className="petit">sur {da(c.budget_da)}</span>
                    </div>
                  )}
                </td>
                <td className="num">
                  {c.objectif_calcule > 0 ? (
                    <div className="deux-lignes">
                      <span className="fort">{nombre(c.objectif_calcule)}</span>
                      <span className="petit">{resultats(c.objectif)}</span>
                    </div>
                  ) : (
                    <span className="sous">—</span>
                  )}
                </td>
                <td className="num">
                  {lancee ? (
                    <div className="deux-lignes">
                      <span className="fort">{nombre(c.resultat)}</span>
                      <span className="petit">{resultats(c.objectif)}</span>
                    </div>
                  ) : (
                    <span className="sous">—</span>
                  )}
                </td>
                <td className="num">{lancee ? <Ecart resultat={c.resultat} objectif={c.objectif_calcule} retard={false} /> : <span className="sous">—</span>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

const adresse = (url: string) => {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u : null
  } catch {
    return null
  }
}

// Sous les campagnes, leurs ad sets et leurs ads : seulement si mon réglage le montre. Les résultats par ligne sont une option de plus.
export function TableAdsetsClient({ campagnes, utm = false }: { campagnes: CampagneClient[]; utm?: boolean }) {
  const avecResultats = campagnes.some((c) => c.adsets?.some((a) => a.resultat !== null))
  const colonnes = utm ? 4 : 3
  return (
    <div className="tableau bloc">
      <table style={{ minWidth: 860 }}>
        <thead>
          <tr>
            <th scope="col">Campagne, ad set ou ad</th>
            <th scope="col">Ciblage ou créatif</th>
            <th scope="col">Lien de destination</th>
            {utm && <th scope="col">UTM</th>}
            {avecResultats && (
              <th scope="col" className="num">
                Résultat
              </th>
            )}
          </tr>
        </thead>
        {campagnes.map((c) => (
          <tbody key={c.id}>
            <tr>
              <td colSpan={colonnes}>
                <div className="deux-lignes">
                  <NomCampagne nom={c.nom} />
                  <span className="petit">{[c.plateforme, c.objectif, c.zone].filter(Boolean).join(', ')}</span>
                </div>
              </td>
              {avecResultats && (
                <td className="num">
                  <div className="deux-lignes">
                    <span className="fort">{nombre(c.resultat)}</span>
                    <span className="petit">{resultats(c.objectif)}</span>
                  </div>
                </td>
              )}
            </tr>
            {(c.adsets ?? []).flatMap((a) => [
              <tr key={`as-${a.ordre}`}>
                <td style={{ paddingLeft: 28 }}>
                  <div className="deux-lignes">
                    <span className="fort">Ad set {a.ordre}</span>
                    <span className="petit" style={{ overflowWrap: 'anywhere' }}>
                      {nomAdSet('…', a.ordre)}
                    </span>
                  </div>
                </td>
                <td colSpan={colonnes - 1}>{a.ciblage || <span className="sous">—</span>}</td>
                {avecResultats && (
                  <td className="num">
                    {a.resultat === null ? (
                      <span className="sous">—</span>
                    ) : (
                      <div className="deux-lignes">
                        <span>{nombre(a.resultat)}</span>
                        {a.objectif_calcule !== null && <span className="petit">sur {nombre(a.objectif_calcule)}</span>}
                      </div>
                    )}
                  </td>
                )}
              </tr>,
              ...a.ads.map((x) => {
                const drive = adresse(x.drive_url)
                const lien = adresse(x.lien_url)
                return (
                  <tr key={`as-${a.ordre}-ad-${x.ordre}`}>
                    <td style={{ paddingLeft: 52 }}>
                      <div className="deux-lignes">
                        <span>Ad {x.ordre}</span>
                        <span className="petit" style={{ overflowWrap: 'anywhere' }}>
                          {nomAd('…', a.ordre, x.ordre)}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="deux-lignes">
                        {drive ? (
                          <a href={drive.href} target="_blank" rel="noopener noreferrer" className="lien fort">
                            Ouvrir dans Drive
                          </a>
                        ) : (
                          <span className="sous">Créatif à venir</span>
                        )}
                        <span className="petit">{libelle(CREATIFS, x.creatif)}</span>
                      </div>
                    </td>
                    <td>
                      <div className="deux-lignes">
                        <span>{libelle(LIENS, x.lien_type)}</span>
                        {x.lien_url && (
                          <span className="petit" style={{ overflowWrap: 'anywhere' }}>
                            {lien ? lien.host : x.lien_url}
                          </span>
                        )}
                      </div>
                    </td>
                    {utm && (
                      <td>
                        {x.lien_type === 'site' && lien ? (
                          <div className="deux-lignes" style={{ alignItems: 'flex-start' }}>
                            <span className="fort">
                              {utmAd(c.plateforme, c.nom, a.ordre, x.ordre).source}, {utmAd(c.plateforme, c.nom, a.ordre, x.ordre).medium}
                            </span>
                            <span className="petit" style={{ overflowWrap: 'anywhere' }}>
                              {utmAd(c.plateforme, c.nom, a.ordre, x.ordre).campaign}
                            </span>
                            <span className="petit">{utmAd(c.plateforme, c.nom, a.ordre, x.ordre).content}</span>
                            <Copier texte={lienFinal(lien.href, utmAd(c.plateforme, c.nom, a.ordre, x.ordre))} label="Copier le lien final" />
                          </div>
                        ) : (
                          <span className="sous">{x.lien_type === 'whatsapp' ? 'Pas d’UTM : la destination est WhatsApp' : 'Pas d’UTM'}</span>
                        )}
                      </td>
                    )}
                    {avecResultats && <td className="num">{x.resultat === null ? <span className="sous">—</span> : nombre(x.resultat)}</td>}
                  </tr>
                )
              }),
            ])}
          </tbody>
        ))}
      </table>
    </div>
  )
}
