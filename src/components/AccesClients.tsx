import Link from 'next/link'
import { confirmerElement, verifierMaintenant } from '@/app/(app)/clients/acces-actions'
import { confirmerAcces } from '@/app/(app)/clients/espace-actions'
import { aRelancer, BLOCAGES, etatElement, etatLien, fini, messageRelance, nomElement, ouIlEnEst, quandCourt, ranger, type Element, type EtatLien } from '@/lib/acces-clients'
import { dateFr } from '@/lib/calculs'
import { lireAccesClient, type AccesClient } from '@/lib/donnees-acces'
import { listerAcces } from '@/lib/donnees'
import { lienWhatsApp } from '@/lib/espace'
import type { Client } from '@/lib/types'
import { Copier } from './Copier'
import { Relancer } from './DemanderAcces'
import { Pastille } from './pastilles'
import { Icone, LienBouton, Tuiles, classeBouton } from './ui'

const PastilleLien = ({ etat }: { etat: EtatLien }) =>
  etat === 'pret' ? (
    <Pastille genre="ok" icone="coche">Prêt</Pastille>
  ) : etat === 'bloque' ? (
    <Pastille genre="alerte" icone="alerte">Bloqué</Pastille>
  ) : etat === 'encours' ? (
    <Pastille genre="attention" icone="horloge">En cours</Pastille>
  ) : (
    <Pastille genre="neutre" icone="envoi">Envoyé</Pastille>
  )

const MOTS = { recu: 'reçu', attente: 'en attente', afaire: 'à faire', sans: 'n’en a pas' }
function Points({ elements, plateforme }: { elements: Element[]; plateforme: string }) {
  const siens = ranger(elements.filter((e) => e.plateforme === plateforme))
  if (!siens.length) return <span className="sous">—</span>
  const dit = siens.map((e) => `${nomElement(plateforme, e.element)} ${MOTS[etatElement(e)]}`).join(', ')
  return (
    <span className="acces-points" role="img" aria-label={dit} title={dit}>
      {siens.map((e) => (
        <i key={e.element} className={etatElement(e)} />
      ))}
    </span>
  )
}

const relance = (c: { contact: string; telephone: string }, elements: Element[], url: string) => {
  const wa = lienWhatsApp(c.telephone)
  return wa && `${wa}?text=${encodeURIComponent(messageRelance(c.contact, elements, url))}`
}

const FILTRES: [string, string][] = [
  ['', 'Tous'],
  ['relancer', 'À relancer'],
  ['bloques', 'Bloqués'],
  ['prets', 'Prêts'],
]

// L'onglet « Accès » de la page Clients (maquette validée le 01/01/2027) : où en est chaque client, en un coup d'œil.
export function SuiviAcces({ liste, filtre, recherche, maintenant, origine }: { liste: AccesClient[]; filtre: string; recherche: string; maintenant: number; origine: string }) {
  const lignes = liste.map((x) => ({ ...x, etat: etatLien(x.lien, x.elements), relancer: aRelancer(x.lien, x.elements, maintenant) }))
  const mot = recherche.trim().toLowerCase()
  const actif = FILTRES.some(([v]) => v === filtre) ? filtre : ''
  const vues = lignes.filter((x) => (!mot || [x.client.nom, x.client.contact].some((t) => t.toLowerCase().includes(mot))) && (actif === 'relancer' ? x.relancer : actif === 'bloques' ? x.etat === 'bloque' : actif === 'prets' ? x.etat === 'pret' : true))
  const nb = (e: EtatLien) => lignes.filter((x) => x.etat === e).length
  const derniere = lignes.map((x) => x.lien.verifie_le ?? '').sort().at(-1)
  if (!liste.length)
    return (
      <div className="bloc vide">
        <p>Aucun accès demandé pour l’instant.</p>
        <LienBouton href="/clients/demander-acces" icone="envoi">
          Demander un accès
        </LienBouton>
      </div>
    )
  return (
    <>
      <Tuiles
        chiffres={[
          { label: 'Prêts à lancer', valeur: String(nb('pret')), note: 'Tous les accès reçus' },
          { label: 'En cours', valeur: String(nb('encours') + nb('envoye')), note: `${nb('envoye')} pas encore ${nb('envoye') > 1 ? 'ouverts' : 'ouvert'}` },
          { label: 'Bloqués', valeur: String(nb('bloque')), note: nb('bloque') ? 'Attendent ton aide' : 'Personne', ton: nb('bloque') ? 'alerte' : undefined },
          { label: 'Dernière vérification', valeur: derniere ? quandCourt(derniere).split(' à ')[1] : '—', note: derniere ? `Le ${quandCourt(derniere).split(' à ')[0]}, automatique` : 'Automatique' },
        ]}
      />
      <div className="ligne entre">
        <nav className="onglets controle" aria-label="Filtrer les accès">
          {FILTRES.map(([v, l]) => (
            <Link key={v} href={`/clients?onglet=acces${v ? `&etat=${v}` : ''}${mot ? `&q=${encodeURIComponent(recherche)}` : ''}`} aria-current={v === actif ? 'true' : undefined} scroll={false}>
              {l}
            </Link>
          ))}
        </nav>
        <form role="search">
          <input type="hidden" name="onglet" value="acces" />
          {actif && <input type="hidden" name="etat" value={actif} />}
          <div className="recherche controle">
            <Icone nom="recherche" />
            <input type="search" name="q" defaultValue={recherche} aria-label="Rechercher un client" placeholder="Rechercher un client" />
          </div>
        </form>
      </div>
      {!vues.length ? (
        <p className="sous">Aucun client ici.</p>
      ) : (
        <div className="tableau bloc" style={{ maxHeight: 560, overflowY: 'auto' }}>
          <table style={{ minWidth: 980 }}>
            <thead>
              <tr>
                <th scope="col">Client</th>
                <th scope="col">Meta</th>
                <th scope="col">TikTok</th>
                <th scope="col">Google</th>
                <th scope="col">Où il en est</th>
                <th scope="col">Vu le</th>
                <th scope="col">État</th>
                <th scope="col" />
              </tr>
            </thead>
            <tbody>
              {vues.map((x) => {
                const fiche = `/clients/${x.client.id}?onglet=acces`
                return (
                  <tr key={x.client.id}>
                    <td>
                      <Link href={fiche} className="fort">
                        {x.client.nom}
                      </Link>
                    </td>
                    <td>
                      <Points elements={x.elements} plateforme="Meta" />
                    </td>
                    <td>
                      <Points elements={x.elements} plateforme="TikTok" />
                    </td>
                    <td>
                      <Points elements={x.elements} plateforme="Google Ads" />
                    </td>
                    <td>{ouIlEnEst(x.lien, x.elements)}</td>
                    <td>{x.lien.vu_le ? quandCourt(x.lien.vu_le) : <span className="sous">—</span>}</td>
                    <td>
                      <PastilleLien etat={x.etat} />
                    </td>
                    <td>
                      {x.etat === 'pret' ? (
                        <Link href={fiche} className={classeBouton('secondaire', 'petit')}>
                          Ouvrir
                        </Link>
                      ) : x.etat === 'bloque' ? (
                        <Link href={fiche} className={classeBouton('principal', 'petit')}>
                          Aider
                        </Link>
                      ) : (
                        <Relancer client={x.client.id} lien={relance(x.client, x.elements, `${origine}/acces/${x.lien.jeton}`)} />
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

// L'onglet « Accès et tracking » de la fiche d'un client : chaque accès, son parcours, et le tracking.
export async function AccesEtTracking({ client, origine }: { client: Client; origine: string }) {
  const [{ lien, elements, journal }, plateformes] = await Promise.all([lireAccesClient(client.id), listerAcces(client.id)])
  const tracking = (
    <div className="bloc pile" style={{ padding: 20 }}>
      <div className="ligne entre">
        <h3 style={{ margin: 0 }}>Tracking</h3>
        <form action={confirmerAcces}>
          <input type="hidden" name="id" value={client.id} />
          <button type="submit" name="action" value={client.tracking_ok_le ? 'tracking-annuler' : 'tracking'} className={client.tracking_ok_le ? 'lien-action' : classeBouton('secondaire', 'petit')}>
            {client.tracking_ok_le ? 'Annuler' : 'Tracking OK'}
          </button>
        </form>
      </div>
      <dl className="acces-parcours">
        <div>
          <dt>Test</dt>
          <dd>{client.tracking_ok_le ? `OK le ${dateFr(client.tracking_ok_le)}` : 'À faire'}</dd>
        </div>
        {lien?.infos.pixel_vu && (
          <div>
            <dt>Dernier événement</dt>
            <dd>{quandCourt(lien.infos.pixel_vu)}</dd>
          </div>
        )}
      </dl>
    </div>
  )
  const dejaRecus = plateformes.filter((p) => p.recu_le).map((p) => p.plateforme)
  const attendus = client.plateformes.filter((p) => !dejaRecus.includes(p))
  if (!lien)
    return (
      <>
        <div className="bloc vide">
          <p>{dejaRecus.length ? `Déjà reçus : ${dejaRecus.join(', ')}.${attendus.length ? ` Pas encore : ${attendus.join(', ')}.` : ''}` : attendus.length ? `Pas encore reçus : ${attendus.join(', ')}.` : 'Aucun accès demandé à ce client.'}</p>
          <LienBouton href={`/clients/demander-acces?client=${client.id}`} genre={dejaRecus.length && !attendus.length ? undefined : 'principal'} icone="envoi">
            Demander un accès
          </LienBouton>
        </div>
        {tracking}
      </>
    )
  const url = `${origine}/acces/${lien.jeton}`
  const etat = etatLien(lien, elements)
  const recus = elements.filter((e) => e.recu_le).length
  const utiles = elements.filter((e) => !e.sans).length
  return (
    <>
      <section className="pile">
        <div className="ligne entre">
          <div className="deux-lignes">
            <h2>Accès</h2>
            <span className="petit">{lien.ouvert_le ? `Lien ouvert le ${quandCourt(lien.ouvert_le)}` : 'Lien pas encore ouvert'}</span>
          </div>
          <div className="ligne" style={{ gap: 10, flexWrap: 'wrap' }}>
            <Pastille genre={etat === 'pret' ? 'ok' : 'attention'} icone={etat === 'pret' ? 'coche' : 'horloge'}>
              {`${recus} ${recus > 1 ? 'reçus' : 'reçu'} sur ${utiles}`}
            </Pastille>
            <LienBouton href={`/clients/demander-acces?client=${client.id}`} icone="crayon">
              Modifier
            </LienBouton>
            <Copier texte={url} label="Copier le lien" bouton />
            {etat !== 'pret' && (
              <>
                <form action={verifierMaintenant}>
                  <input type="hidden" name="id" value={client.id} />
                  <button type="submit" className={classeBouton()}>
                    <Icone nom="cycle" />
                    Vérifier maintenant
                  </button>
                </form>
                <Relancer client={client.id} lien={relance(client, elements, url)} principal />
              </>
            )}
          </div>
        </div>
        {lien.blocage && etat !== 'pret' && (
          <div className="bloc ligne entre" style={{ padding: '14px 18px' }}>
            <span className="ligne" style={{ gap: 12 }}>
              <Pastille genre="alerte" icone="alerte">Bloqué</Pastille>
              <span className="deux-lignes">
                <span className="fort">{lien.blocage === 'appel' && lien.appel_le ? `Appel le ${quandCourt(lien.appel_le)}` : BLOCAGES[lien.blocage]}</span>
                {lien.blocage_detail && <span className="petit">{lien.blocage_detail}</span>}
              </span>
            </span>
            <span className="ligne" style={{ gap: 10 }}>
              {lien.blocage === 'erreur' && lien.capture && (
                <a href={`/clients/${client.id}/capture`} target="_blank" rel="noopener" className={classeBouton('secondaire', 'petit')}>
                  Voir la capture
                </a>
              )}
              {lienWhatsApp(client.telephone) && (
                <a href={lienWhatsApp(client.telephone) as string} target="_blank" rel="noopener noreferrer" className={classeBouton('secondaire', 'petit')}>
                  <Icone nom="whatsapp" taille={15} />
                  Lui écrire
                </a>
              )}
              <form action={confirmerElement}>
                <input type="hidden" name="id" value={client.id} />
                <button type="submit" name="action" value="debloquer" className={classeBouton('secondaire', 'petit')}>
                  Débloqué
                </button>
              </form>
            </span>
          </div>
        )}
        <div className="tableau bloc">
          <table style={{ minWidth: 860 }}>
            <thead>
              <tr>
                <th scope="col">Accès</th>
                <th scope="col">Plateforme</th>
                <th scope="col">Compte du client</th>
                <th scope="col">Demandé</th>
                <th scope="col">Reçu</th>
                <th scope="col">État</th>
                <th scope="col" />
              </tr>
            </thead>
            <tbody>
              {ranger(elements).map((e) => (
                <tr key={`${e.plateforme}/${e.element}`}>
                  <td className="fort">{nomElement(e.plateforme, e.element)}</td>
                  <td>{e.plateforme}</td>
                  <td style={{ overflowWrap: 'anywhere' }}>{e.nom || e.compte ? <span title={e.compte || undefined}>{e.nom || e.compte}</span> : <span className="sous">—</span>}</td>
                  <td>{e.demande_le ? dateFr(e.demande_le) : <span className="sous">—</span>}</td>
                  <td>{e.recu_le ? dateFr(e.recu_le) : <span className="sous">—</span>}</td>
                  <td>
                    {e.recu_le ? (
                      <Pastille genre="ok" icone="coche">Reçu</Pastille>
                    ) : e.sans ? (
                      <Pastille genre="discret" icone="croix">N’en a pas</Pastille>
                    ) : e.fait_le ? (
                      <Pastille genre="attention" icone="horloge">En attente</Pastille>
                    ) : (
                      <Pastille genre="discret" icone="horloge">À faire</Pastille>
                    )}
                  </td>
                  <td>
                    <form action={confirmerElement}>
                      <input type="hidden" name="id" value={client.id} />
                      <input type="hidden" name="plateforme" value={e.plateforme} />
                      <input type="hidden" name="element" value={e.element} />
                      {fini(e) ? (
                        <button type="submit" name="action" value="annuler" className="lien-action">
                          Annuler
                        </button>
                      ) : (
                        <button type="submit" name="action" value="recu" className={classeBouton('secondaire', 'petit')}>
                          Je l’ai reçu
                        </button>
                      )}
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="acces-deux">
        <div className="bloc pile" style={{ padding: 20 }}>
          <h3 style={{ margin: 0 }}>Son parcours</h3>
          {journal.length ? (
            <dl className="acces-parcours" tabIndex={0}>
              {journal.map((j, i) => (
                <div key={i}>
                  <dt>{quandCourt(j.le)}</dt>
                  <dd>{j.texte}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="sous">Rien pour l’instant.</p>
          )}
        </div>
        {tracking}
      </div>
    </>
  )
}
