import type { Metadata } from 'next'
import Link from 'next/link'
import { traiterDemande } from '@/app/(app)/clients/actions'
import { Remarque } from '@/components/plan'
import { Entete, classeBouton } from '@/components/ui'
import { champsDemande } from '@/lib/ads'
import { nomBudget } from '@/lib/budgets'
import { dateFr, jourDe } from '@/lib/calculs'
import { listerAValider, listerDemandesPlan } from '@/lib/donnees'
import { ReponseDemande } from '@/components/ReponseDemande'
import { Pastille } from '@/components/pastilles'
import { etiquette, libelleChangement, valeurLue } from '@/lib/demandes-plan'
import { TYPES_CLIENT, libelle } from '@/lib/espace'
import { da } from '@/lib/format'
import { totalPlan } from '@/lib/plan-agence'

export const metadata: Metadata = { title: 'À valider' }

const heure = (instant: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit' }).format(new Date(instant))

// Ma file « À valider » : ce que mes clients ont envoyé depuis leur espace et qui attend ma réponse.
// Le plus ancien est en haut. Rien ne s'ouvre et rien ne change avant ma réponse.
export default async function AValider() {
  const [{ budgets, demandes, ouverts, plans }, demandesPlan] = await Promise.all([listerAValider(), listerDemandesPlan()])
  // Le bon de commande choisi par le client, sinon son dernier bon de commande ouvert.
  const bcDe = (d: (typeof demandes)[number]) => {
    const siens = ouverts.filter((b) => b.client_id === d.client_id)
    const choisi = champsDemande(d.texte)['Bon de commande']?.split(',')[0]
    return siens.find((b) => choisi && nomBudget(b) === choisi) ?? siens[0]
  }
  const total = budgets.length + demandes.length + plans.length + demandesPlan.length
  return (
    <>
      <Entete titre="À valider" sous={total === 0 ? 'Rien n’attend ta réponse.' : `${total} ${total > 1 ? 'envois attendent' : 'envoi attend'} ta réponse.`} />
      <section className="pile">
        <h2>Bons de commande</h2>
        {budgets.length === 0 ? (
          <p className="sous">Aucun bon de commande à accepter.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 760 }}>
              <thead>
                <tr>
                  <th scope="col">Reçu le</th>
                  <th scope="col">De qui</th>
                  <th scope="col">Détail</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {budgets.map((b) => (
                  <tr key={b.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div className="deux-lignes">
                        <span>{dateFr(b.recu_le ? jourDe(b.recu_le) : b.date)}</span>
                        {b.recu_le && <span className="petit">{heure(b.recu_le)}</span>}
                      </div>
                    </td>
                    <td>
                      <div className="deux-lignes">
                        <Link href={`/clients/${b.client_id}`} className="fort" style={{ color: 'inherit' }}>
                          {b.client_nom}
                        </Link>
                        <span className="petit">{libelle(TYPES_CLIENT, b.client_type)}</span>
                      </div>
                    </td>
                    <td>
                      <div className="deux-lignes">
                        <span className="fort">
                          {nomBudget(b)}, budget de {da(b.budget)}
                        </span>
                        <span className="petit">Créé par le client dans son espace</span>
                      </div>
                    </td>
                    <td>
                      <Link href={`/plan/accepter?budget=${b.id}`} className={classeBouton('principal')}>
                        Ouvrir
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="pile">
        <h2>Plans média</h2>
        {plans.length === 0 ? (
          <p className="sous">Aucun plan média à vérifier.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 760 }}>
              <thead>
                <tr>
                  <th scope="col">Reçu le</th>
                  <th scope="col">De qui</th>
                  <th scope="col">Détail</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {plans.map((p) => (
                  <tr key={p.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {p.envoye_le ? (
                        <div className="deux-lignes">
                          <span>{dateFr(jourDe(p.envoye_le))}</span>
                          <span className="petit">{heure(p.envoye_le)}</span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <div className="deux-lignes">
                        <span className="fort">{p.agence_nom}</span>
                        <Link href={`/clients/${p.client_id}`} className="petit" style={{ color: 'inherit' }}>
                          {p.client_nom}
                        </Link>
                      </div>
                    </td>
                    <td>
                      <div className="deux-lignes">
                        <span className="fort">
                          {p.bc}, {p.campagnes.length} campagne{p.campagnes.length > 1 ? 's' : ''}, {da(totalPlan(p.campagnes))}
                        </span>
                        <span className="petit">Objectifs : {[...new Set(p.campagnes.map((c) => c.objectif.split(' · ')[0]).filter(Boolean))].join(', ') || '—'}</span>
                      </div>
                    </td>
                    <td>
                      <Link href={`/a-valider/plan/${p.id}`} className={classeBouton('principal')}>
                        Ouvrir
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="pile">
        <h2>Demandes des agences</h2>
        {demandesPlan.length === 0 ? (
          <p className="sous">Aucune demande de modification, de pause ou d’arrêt.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 980 }}>
              <thead>
                <tr>
                  <th scope="col">Reçue le</th>
                  <th scope="col">De qui</th>
                  <th scope="col">À valider</th>
                  <th scope="col">Détail</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {demandesPlan.map((d) => {
                  const arret = d.changements.some((c) => c.quoi === 'arret')
                  const pause = d.changements.some((c) => c.quoi === 'pause')
                  const nom = (id: string) => {
                    const c = d.campagnes.find((x) => x.id === id)
                    return c ? etiquette(c, d.campagnes) : 'une campagne'
                  }
                  return (
                    <tr key={d.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div className="deux-lignes">
                          <span>{dateFr(jourDe(d.le))}</span>
                          <span className="petit">{heure(d.le)}</span>
                        </div>
                      </td>
                      <td>
                        <div className="deux-lignes">
                          <span className="fort">{d.agence_nom}</span>
                          <Link href={`/clients/${d.client_id}`} className="petit" style={{ color: 'inherit' }}>
                            {d.client_nom}
                          </Link>
                        </div>
                      </td>
                      <td>
                        <Pastille genre="attention" icone={arret || pause ? 'horloge' : 'crayon'}>
                          {arret ? 'Demande d’arrêt' : pause ? 'Demande de pause' : 'Demande de modification'}
                        </Pastille>
                      </td>
                      <td>
                        <div className="pile" style={{ gap: 4 }}>
                          {d.changements.map((c, i) => (
                            <span key={i}>
                              {libelleChangement(c.quoi, nom(c.campagne_id)).replace(/^./, (x) => x.toUpperCase())}
                              {c.quoi === 'pause' || c.quoi === 'arret' ? '' : ` : de ${valeurLue(c.avant)} à ${valeurLue(c.apres)}`}
                            </span>
                          ))}
                          {d.justificatif && (
                            <span className="petit">
                              <span className="fort">Justificatif de l’agence : </span>
                              {d.justificatif}
                            </span>
                          )}
                          {d.message && <span className="petit">Message : {d.message}</span>}
                          <span className="petit">{d.bc}.</span>
                          <Link href={`/clients/${d.client_id}/budgets/${d.budget_id}/historique`} className="petit fort" style={{ color: 'var(--rubis)' }}>
                            Voir l’historique du plan
                          </Link>
                        </div>
                      </td>
                      <td>
                        <ReponseDemande id={d.id} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="pile">
        <h2>Demandes de campagne</h2>
        {demandes.length === 0 ? (
          <p className="sous">Aucune demande de campagne.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 760 }}>
              <thead>
                <tr>
                  <th scope="col">Reçue le</th>
                  <th scope="col">De qui</th>
                  <th scope="col">Demande</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {demandes.map((d) => (
                  <tr key={d.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div className="deux-lignes">
                        <span>{dateFr(jourDe(d.created_at))}</span>
                        <span className="petit">{heure(d.created_at)}</span>
                      </div>
                    </td>
                    <td>
                      <div className="deux-lignes">
                        <Link href={`/clients/${d.client_id}`} className="fort" style={{ color: 'inherit' }}>
                          {d.client_nom}
                        </Link>
                        <span className="petit">{libelle(TYPES_CLIENT, d.client_type)}</span>
                      </div>
                    </td>
                    <td style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>{d.texte}</td>
                    <td>
                      <div className="pile" style={{ gap: 8, justifyItems: 'end' }}>
                        {bcDe(d) ? (
                          <Link href={`/plan/campagne?budget=${bcDe(d)!.id}&demande=${d.id}`} className={classeBouton('principal')} style={{ whiteSpace: 'nowrap' }}>
                            Préparer la campagne
                          </Link>
                        ) : (
                          <Link href={`/clients/${d.client_id}`} className={classeBouton('principal')} style={{ whiteSpace: 'nowrap' }}>
                            Ouvrir un bon de commande
                          </Link>
                        )}
                        <form action={traiterDemande}>
                          <input type="hidden" name="id" value={d.id} />
                          <button type="submit" className={classeBouton()} style={{ whiteSpace: 'nowrap' }}>
                            Classer sans campagne
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <Remarque>L’envoi le plus ancien est en haut. Rien ne s’ouvre et rien ne change avant ta réponse.</Remarque>
      <Remarque>Un bon de commande créé par un client attend ton accord : c’est toujours toi qui l’acceptes, et son budget s’ouvre à ce moment-là.</Remarque>
      <Remarque>Un refus demande toujours un motif : l’agence ou le client le lit dans son espace.</Remarque>
      <Remarque>Un plan média envoyé par une agence ne se lance pas avant ton acceptation : tu y ajoutes le compte pub et le coût de chaque campagne.</Remarque>
      <Remarque>Une pause ou un arrêt arrive toujours avec le justificatif de l’agence. Si tu acceptes, la campagne passe « En pause » ou « Terminée ».</Remarque>
      <Remarque>« Préparer la campagne » ouvre le plan média du bon de commande, avec la plateforme, l’objectif, la zone et le début déjà remplis. La demande quitte cette file quand la campagne est enregistrée.</Remarque>
    </>
  )
}
