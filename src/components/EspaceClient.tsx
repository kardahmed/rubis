import { confirmerAcces, reglerPlateformes } from '@/app/(app)/clients/espace-actions'
import { etatAcces, plateformesDemandees, type AccesPlateforme } from '@/lib/acces'
import { PLATEFORMES } from '@/lib/ads'
import { dateFr, jourDe } from '@/lib/calculs'
import type { Client, Espace } from '@/lib/types'
import { Pastille } from './pastilles'
import { Remarque } from './plan'
import { Icone, LienBouton, classeBouton } from './ui'

// De mon côté, sur la fiche du client : son invitation, les plateformes que je lui demande,
// puis où en est le partage des accès. Le client dit « C'est fait », je confirme « Accès reçu », et je teste le tracking.
// Pour le client d'une agence (`agence`), pas d'invitation : il ne voit pas Rubis, c'est son agence qui partage ses accès.
// Pour une agence (`invitationSeule`), l'invitation seulement : les accès se partagent client par client.
// Pour un client sans accès à la plateforme (`sansInvitation`, 17/12/2026) : les plateformes et le suivi des accès seulement.
export function EspaceClient({ client, espace, acces, agence, invitationSeule, sansInvitation }: { client: Client; espace: Espace | null; acces: AccesPlateforme[]; agence?: string; invitationSeule?: boolean; sansInvitation?: boolean }) {
  const demandees = plateformesDemandees(client.plateformes)
  const de = (p: string) => acces.find((a) => a.plateforme === p)
  const recus = demandees.filter((p) => de(p)?.recu_le).length
  const pret = demandees.length > 0 && recus === demandees.length && Boolean(client.tracking_ok_le)
  return (
    <>
      {!agence && !sansInvitation && (
        <section className="pile">
          <div className="ligne entre">
            <h2>Invitation</h2>
            <LienBouton href={`/clients/${client.id}/inviter`} icone="envoi">
              {espace ? 'Renvoyer l’invitation' : 'Inviter dans son espace'}
            </LienBouton>
          </div>
          <dl className="coordonnees">
            <div>
              <dt>Invitation</dt>
              <dd>{espace ? `Créée le ${dateFr(jourDe(espace.invite_le))}` : <span className="sous">Pas encore invité</span>}</dd>
            </div>
            <div>
              <dt>Première connexion</dt>
              <dd>{espace?.connecte_le ? `Le ${dateFr(jourDe(espace.connecte_le))}` : <span className="sous">Pas encore connecté</span>}</dd>
            </div>
            {espace && (
              <div>
                <dt>Adresse de connexion</dt>
                <dd>{espace.email}</dd>
              </div>
            )}
          </dl>
        </section>
      )}
      {!invitationSeule && (
        <>
          <section className="pile">
            <h2>Plateformes demandées</h2>
            <form action={reglerPlateformes} className="pile">
              <input type="hidden" name="id" value={client.id} />
              <div className="coches">
                {PLATEFORMES.map((p) => (
                  <label key={p}>
                    <input type="checkbox" name="plateforme" value={p} defaultChecked={client.plateformes.includes(p)} />
                    {p}
                  </label>
                ))}
              </div>
              <div className="ligne">
                <button type="submit" className={classeBouton()}>
                  <Icone nom="coche" />
                  Enregistrer les plateformes
                </button>
              </div>
            </form>
            {!sansInvitation && <Remarque>{agence ? `${agence} voit seulement les plateformes cochées, pour ce client.` : 'Le client voit seulement les plateformes cochées.'}</Remarque>}
          </section>

          <section className="pile">
            <div className="ligne entre">
              <h2>Accès et tracking</h2>
              {demandees.length > 0 && (
                <span className="sous">
                  {recus} accès {recus > 1 ? 'reçus' : 'reçu'} sur {demandees.length}
                </span>
              )}
            </div>
            {demandees.length === 0 ? (
              <p className="sous">Coche d’abord les plateformes demandées à ce client.</p>
            ) : (
              <div className="tableau bloc">
                <table style={{ minWidth: 720 }}>
                  <thead>
                    <tr>
                      <th scope="col">Plateforme</th>
                      <th scope="col">{agence ? 'Côté agence' : 'Côté client'}</th>
                      <th scope="col">État</th>
                      <th scope="col" />
                    </tr>
                  </thead>
                  <tbody>
                    {demandees.map((p) => {
                      const a = de(p)
                      const etat = etatAcces(a)
                      return (
                        <tr key={p}>
                          <td className="fort">{p}</td>
                          <td>{a?.fait_le ? `« C’est fait » le ${dateFr(a.fait_le)}` : <span className="sous">Pas encore fait</span>}</td>
                          <td>
                            {etat === 'recu' ? (
                              <div className="deux-lignes" style={{ alignItems: 'flex-start' }}>
                                <Pastille genre="ok" icone="coche">
                                  Accès reçu
                                </Pastille>
                                <span className="petit">Confirmé le {dateFr(a?.recu_le)}</span>
                              </div>
                            ) : etat === 'attente' ? (
                              <Pastille genre="attention" icone="horloge">
                                À confirmer
                              </Pastille>
                            ) : (
                              <Pastille genre="discret" icone="horloge">
                                À faire
                              </Pastille>
                            )}
                          </td>
                          <td>
                            <form action={confirmerAcces}>
                              <input type="hidden" name="id" value={client.id} />
                              <input type="hidden" name="plateforme" value={p} />
                              {etat === 'recu' ? (
                                <button type="submit" name="action" value="annuler" className="lien-action">
                                  Annuler
                                </button>
                              ) : (
                                <button type="submit" name="action" value="recu" className={classeBouton(etat === 'attente' ? 'principal' : undefined)}>
                                  Accès reçu
                                </button>
                              )}
                            </form>
                          </td>
                        </tr>
                      )
                    })}
                    <tr>
                      <td className="fort">Tracking</td>
                      <td>Tu le testes toi-même, une fois les accès reçus</td>
                      <td>
                        {client.tracking_ok_le ? (
                          <div className="deux-lignes" style={{ alignItems: 'flex-start' }}>
                            <Pastille genre="ok" icone="coche">
                              Tracking OK
                            </Pastille>
                            <span className="petit">Testé le {dateFr(client.tracking_ok_le)}</span>
                          </div>
                        ) : (
                          <Pastille genre="discret" icone="horloge">
                            À tester
                          </Pastille>
                        )}
                      </td>
                      <td>
                        <form action={confirmerAcces}>
                          <input type="hidden" name="id" value={client.id} />
                          {client.tracking_ok_le ? (
                            <button type="submit" name="action" value="tracking-annuler" className="lien-action">
                              Annuler
                            </button>
                          ) : (
                            <button type="submit" name="action" value="tracking" className={classeBouton()}>
                              Tracking OK
                            </button>
                          )}
                        </form>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
            {demandees.length > 0 && <Remarque>{pret ? 'Tout est vert : le client est prêt à lancer.' : 'Quand tout est vert, le client est prêt à lancer.'}</Remarque>}
          </section>
        </>
      )}
    </>
  )
}
