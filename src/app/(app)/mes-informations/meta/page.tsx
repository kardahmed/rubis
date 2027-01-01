import type { Metadata } from 'next'
import Link from 'next/link'
import { ChoixClientAudience } from '@/components/ChoixClientAudience'
import { PhotoPage } from '@/components/PhotoPage'
import { RappelConnexionMeta } from '@/components/RappelMeta'
import { ChoixCompteRubis } from '@/components/ChoixCompteRubis'
import { Copier } from '@/components/Copier'
import { Pastille } from '@/components/pastilles'
import { Entete, Icone, Message, classeBouton, type NomIcone } from '@/components/ui'
import { ajouterJours, aujourdhui, dateFr, jourDe } from '@/lib/calculs'
import { listerClientsCourts, listerComptesPub } from '@/lib/donnees'
import { adresseRetourMeta, etatCompteMeta, lireConnexionMeta, lireEtatLecture, listerComptesMeta, listerPagesMeta, type CompteMeta, type ConnexionMeta, type EtatLecture, type PageMeta } from '@/lib/donnees-meta'
import { nombre, taux } from '@/lib/format'
import { PERMISSIONS, formeSecretMeta, metaPret, permissionAccordee } from '@/lib/meta-cle'
import { uniteDevise } from '@/lib/meta-libelles'
import { derniersTaux, listerPeriodesTaux, type DernierTaux, type PeriodeTaux } from '@/lib/meta-taux'
import { adminPret } from '@/lib/supabase/admin'
import { rattacherPageMeta, basculerCompteMeta, basculerPageMeta, deconnecterMeta, lireMaintenantMeta, relierCompteMeta, ajouterTauxPeriode, supprimerTauxPeriode } from './actions'

export const metadata: Metadata = { title: 'Meta' }

const NB = ' '
const HEURE = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit' })
// Un instant de la base, à l'heure d'Algérie : « 06/12/2026 à 14 h 00 ».
const quand = (instant: string) => `${dateFr(jourDe(instant))} à ${HEURE.format(new Date(instant)).replace(':', `${NB}h${NB}`)}`
// « 0,01183 » : quatre chiffres qui comptent, virgule.
const valeurCourte = (t: DernierTaux) => String(Number(t.valeur_dollar.toPrecision(4))).replace('.', ',')
const pluriel = (n: number, un: string, plusieurs: string) => `${n}${NB}${n > 1 ? plusieurs : un}`

// Ce qui vient de se passer, dit en une phrase en haut de la page.
const MESSAGES: Record<string, { genre: 'ok' | 'erreur'; texte: string }> = {
  ok: { genre: 'ok', texte: 'Meta est connecté. Coche les comptes pub que Rubis doit lire.' },
  liste: { genre: 'erreur', texte: 'Meta est connecté, mais la liste de tes comptes n’a pas pu être lue. Clique « Lire maintenant ».' },
  lecture: { genre: 'ok', texte: 'La lecture est lancée. Elle continue toute seule : recharge la page dans une minute pour voir où elle en est.' },
  deconnecte: { genre: 'ok', texte: 'Meta est déconnecté. Rubis ne lit plus rien.' },
  refus: { genre: 'erreur', texte: 'La fenêtre de Meta a été fermée sans accepter. Rien n’a changé.' },
  expire: { genre: 'erreur', texte: 'La demande a expiré avant le retour de Meta. Recommence.' },
  reconnecter: { genre: 'erreur', texte: 'Meta a fermé la connexion. Clique « Reconnecter ».' },
  attendre: { genre: 'erreur', texte: 'Meta demande d’attendre un peu avant la prochaine lecture. Réessaie dans quelques minutes.' },
  deja: { genre: 'erreur', texte: 'Ce compte pub de Rubis est déjà relié à un autre compte de Meta.' },
  cle: { genre: 'erreur', texte: 'Il manque la clé de Rubis chez Meta. Les étapes sont juste en dessous.' },
  secret: { genre: 'erreur', texte: 'Meta refuse la clé secrète de Rubis. Sur Hostinger, recolle la clé dans META_APP_SECRET, enregistre, puis clique « Connecter Meta ».' },
  taux: { genre: 'ok', texte: 'Ton taux est enregistré. Les jours de sa période sont convertis avec lui ; les jours d’avant ne bougent pas.' },
  taux_retire: { genre: 'ok', texte: 'Ce taux est retiré. Ses jours reprennent le taux d’avant, ou celui du marché.' },
  taux_deja: { genre: 'erreur', texte: 'Un taux commence déjà ce jour-là. Choisis une autre date de début.' },
  taux_date: { genre: 'erreur', texte: 'Choisis la date à partir de laquelle ce taux compte.' },
  taux_valeur: { genre: 'erreur', texte: 'Ce taux n’est pas un nombre. Écris par exemple 0,012.' },
  page_rattachee: { genre: 'ok', texte: 'La page est rattachée. À l’envoi d’une campagne de ce client, elle sera proposée.' },
  erreur: { genre: 'erreur', texte: 'Ça n’a pas abouti. Réessaie.' },
}

const ICONE_ETAT: Record<string, NomIcone> = { ok: 'coche', attention: 'horloge', alerte: 'alerte', discret: 'croix' }

// Les comptes rangés par BM : celui où Rubis lit déjà un compte d'abord, sinon le plus gros ; les comptes sans BM à la fin.
type Groupe = { id: string; nom: string; comptes: CompteMeta[] }
function rangerParBm(comptes: CompteMeta[]): Groupe[] {
  const groupes = new Map<string, Groupe>()
  for (const c of comptes) {
    const g = groupes.get(c.bm_id) ?? { id: c.bm_id, nom: c.bm_nom, comptes: [] }
    g.comptes.push(c)
    groupes.set(c.bm_id, g)
  }
  const lus = (g: Groupe) => g.comptes.filter((c) => c.lu).length
  return [...groupes.values()].sort((a, b) => Number(a.id === '') - Number(b.id === '') || lus(b) - lus(a) || b.comptes.length - a.comptes.length || a.nom.localeCompare(b.nom))
}

function TableComptes({ comptes, rubis, tauxDuJour }: { comptes: CompteMeta[]; rubis: { id: string; label: string }[]; tauxDuJour: Map<string, DernierTaux> }) {
  return (
    <div className="tableau bloc">
      <table style={{ minWidth: 900 }}>
        <thead>
          <tr>
            <th scope="col" className="case">
              <span className="hors-ecran">Lu par Rubis</span>
            </th>
            <th scope="col">Compte pub sur Meta</th>
            <th scope="col">Devise</th>
            <th scope="col">État sur Meta</th>
            <th scope="col">Compte pub dans Rubis</th>
            <th scope="col" className="droite">
              Dernière lecture
            </th>
          </tr>
        </thead>
        <tbody>
          {comptes.map((c) => {
            const etat = etatCompteMeta(c.etat)
            const cochable = c.donne && etat.lisible
            return (
              <tr key={c.id}>
                <td className="case">
                  <form action={basculerCompteMeta}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="lu" value={c.lu ? '0' : '1'} />
                    <button type="submit" role="switch" aria-checked={c.lu} aria-label={`Rubis lit ${c.nom || c.id}`} className="commutateur" disabled={!cochable && !c.lu} />
                  </form>
                </td>
                <td>
                  <div className="deux-lignes">
                    <span className="fort">{c.nom || 'Sans nom'}</span>
                    <span className="sous petit">{c.id}</span>
                  </div>
                </td>
                <td>
                  <div className="deux-lignes" style={{ gap: 6 }}>
                    <span>{c.devise || <span className="sous">—</span>}</span>
                    {/* Un compte lu qui n'est pas en dollars : sa devise se compte en dollars, à ma valeur. */}
                    {c.lu && c.devise && c.devise !== 'USD' && (
                      <span className="sous petit" style={{ whiteSpace: 'nowrap' }}>
                        {tauxDuJour.get(c.devise) ? `1 ${uniteDevise(c.devise)} = ${valeurCourte(tauxDuJour.get(c.devise) as DernierTaux)} $ ${(tauxDuJour.get(c.devise) as DernierTaux).mien ? '(ton taux)' : `(marché, le ${dateFr((tauxDuJour.get(c.devise) as DernierTaux).jour)})`}` : 'Taux du jour en cours de chargement'}
                      </span>
                    )}
                  </div>
                </td>
                <td>
                  {c.donne ? (
                    <Pastille genre={etat.ton} icone={ICONE_ETAT[etat.ton]}>
                      {etat.label}
                    </Pastille>
                  ) : (
                    <Pastille genre="discret" icone="croix">
                      Plus donné par Meta
                    </Pastille>
                  )}
                </td>
                <td style={{ minWidth: 240 }}>
                  {c.lu || c.compte_pub_id ? <ChoixCompteRubis id={c.id} valeur={c.compte_pub_id ?? ''} comptes={rubis} action={relierCompteMeta} /> : <span className="sous">—</span>}
                </td>
                <td className="droite">{c.lu_le ? quand(c.lu_le) : <span className="sous">{c.lu ? 'Pas encore lu' : '—'}</span>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function TitreBm({ groupe }: { groupe: Groupe }) {
  const lus = groupe.comptes.filter((c) => c.lu).length
  return (
    <div className="ligne entre" style={{ alignItems: 'baseline' }}>
      <div className="ligne" style={{ alignItems: 'baseline', gap: 10 }}>
        <h3>{groupe.id ? groupe.nom || 'BM sans nom' : 'Comptes sans BM'}</h3>
        <span className="sous petit">
          {groupe.id ? `BM ${groupe.id}, ` : ''}
          {pluriel(groupe.comptes.length, 'compte pub', 'comptes pub')}
        </span>
      </div>
      <span className="sous petit">{lus ? pluriel(lus, 'compte lu', 'comptes lus') : 'Aucun compte lu'}</span>
    </div>
  )
}

function Comptes({ comptes, rubis, tauxDuJour }: { comptes: CompteMeta[]; rubis: { id: string; label: string }[]; tauxDuJour: Map<string, DernierTaux> }) {
  const groupes = rangerParBm(comptes)
  const [premier, ...autres] = groupes
  const lus = comptes.filter((c) => c.lu).length
  const autresBm = autres.filter((g) => g.id).length
  const sansBm = autres.find((g) => !g.id)?.comptes.length ?? 0
  const autresComptes = autres.reduce((n, g) => n + g.comptes.length, 0)
  const autresLus = autres.reduce((n, g) => n + g.comptes.filter((c) => c.lu).length, 0)
  const titreAutres = [autresBm ? pluriel(autresBm, 'autre BM', 'autres BM') : '', sansBm ? pluriel(sansBm, 'compte sans BM', 'comptes sans BM') : ''].filter(Boolean).join(' et ')
  return (
    <section className="pile">
      <div className="ligne entre">
        <h2>Comptes pub lus par Rubis</h2>
        <span className="ligne" style={{ gap: 16 }}>
          <span className="sous">
            {pluriel(lus, 'compte lu', 'comptes lus')} sur {comptes.length}
          </span>
          <Link href="/mes-informations/meta/audiences" className="lien">
            Leurs audiences
          </Link>
        </span>
      </div>
      <p className="sous">
        Coche les comptes que Rubis doit lire. Chaque compte coché se relie à un de tes comptes pub de Rubis. S’il n’est pas en dollars, Rubis convertit ses dépenses jour par jour, au taux du marché de chaque jour, qu’il charge tout seul : un jour passé ne bouge plus.
      </p>
      {!premier ? (
        <p className="sous">Meta n’a donné aucun compte pub à cette connexion. Clique « Modifier les comptes donnés ».</p>
      ) : (
        <>
          <TitreBm groupe={premier} />
          <TableComptes comptes={premier.comptes} rubis={rubis} tauxDuJour={tauxDuJour} />
          {autres.length > 0 && (
            <details className="repli" open={autresLus > 0}>
              <summary>
                <span className="deux-lignes">
                  <span className="fort">{titreAutres}</span>
                  <span className="sous petit">
                    {pluriel(autresComptes, 'compte pub', 'comptes pub')}, {autresLus ? `${pluriel(autresLus, 'lu', 'lus')} par Rubis` : 'aucun lu par Rubis'}
                  </span>
                </span>
                <span className={classeBouton('secondaire')} aria-hidden="true">
                  <span className="si-ferme">Afficher</span>
                  <span className="si-ouvert">Masquer</span>
                </span>
              </summary>
              <div className="pile">
                {autres.map((g) => (
                  <div className="pile" key={g.id || 'sans'}>
                    <TitreBm groupe={g} />
                    <TableComptes comptes={g.comptes} rubis={rubis} tauxDuJour={tauxDuJour} />
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </section>
  )
}

function Pages({ pages, clients }: { pages: PageMeta[]; clients: { id: string; nom: string }[] }) {
  const lues = pages.filter((p) => p.lue).length
  const sansClient = pages.filter((p) => p.donnee && !p.client_id).length
  // Les pages lues d'abord, puis les autres par nom.
  const triees = [...pages].sort((a, b) => Number(b.lue) - Number(a.lue) || a.nom.localeCompare(b.nom))
  return (
    <section className="pile">
      <div className="ligne entre">
        <h2>Pages</h2>
        <span className="sous">
          {pluriel(lues, 'page lue', 'pages lues')} sur {pages.length}
          {sansClient ? `, ${pluriel(sansClient, 'à rattacher', 'à rattacher')}` : ''}
        </span>
      </div>
      <p className="sous">Rattache chaque page à son client : à l’envoi d’une campagne, Rubis ne propose que les pages de ce client. « Lue » : Rubis lit son texte, son image ou sa vidéo, pour te montrer chaque créatif à côté de ses chiffres.</p>
      {pages.length === 0 ? (
        <p className="sous">Meta n’a donné aucune page à cette connexion.</p>
      ) : (
        <div className="tableau bloc">
          <table style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th scope="col" className="case">
                  <span className="hors-ecran">Lue par Rubis</span>
                </th>
                <th scope="col">Page</th>
                <th scope="col">Instagram</th>
                <th scope="col">Client</th>
              </tr>
            </thead>
            <tbody>
              {triees.map((p) => (
                <tr key={p.id}>
                  <td className="case">
                    <form action={basculerPageMeta}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="lue" value={p.lue ? '0' : '1'} />
                      <button type="submit" role="switch" aria-checked={p.lue} aria-label={`Rubis lit la page ${p.nom || p.id}`} className="commutateur" disabled={!p.donnee && !p.lue} />
                    </form>
                  </td>
                  <td>
                    <div className="ligne" style={{ gap: 10, flexWrap: 'nowrap' }}>
                      <PhotoPage photo={p.photo} nom={p.nom} />
                      <div className="deux-lignes">
                        <span className="fort">{p.nom || 'Sans nom'}</span>
                        <span className="sous petit">{p.donnee ? p.categorie || p.id : 'Plus donnée par Meta'}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    {p.instagram ? (
                      <Pastille genre="ok" icone="coche">
                        {/^\d+$/.test(p.instagram) ? 'Relié' : `@${p.instagram}`}
                      </Pastille>
                    ) : (
                      <Pastille genre="discret" icone="croix">
                        Pas relié
                      </Pastille>
                    )}
                  </td>
                  <td style={{ minWidth: 220 }}>
                    <ChoixClientAudience id={p.id} valeur={p.client_id ?? ''} clients={clients} action={rattacherPageMeta} libelle="Client de cette page" />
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

function Connexion({ connexion, comptes, pages, jour }: { connexion: ConnexionMeta; comptes: CompteMeta[]; pages: PageMeta[]; jour: string }) {
  const fin = connexion.expire_le ? jourDe(connexion.expire_le) : null
  const expiree = fin !== null && fin < jour
  const donnes = comptes.filter((c) => c.donne)
  const bms = new Set(donnes.filter((c) => c.bm_id).map((c) => c.bm_id)).size
  const manque = PERMISSIONS.some((p) => !permissionAccordee(p, connexion.accordees))
  return (
    <section className="pile">
      <div className="ligne entre">
        <h2>Connexion</h2>
        <div className="ligne">
          {/* Des formulaires, pas des liens : le départ vers Meta est une vraie navigation du navigateur, jamais un préchargement. */}
          <form method="get" action="/api/meta/connexion">
            <input type="hidden" name="redemander" value="1" />
            <button type="submit" className={classeBouton('secondaire')}>
              <Icone nom="crayon" />
              Modifier les comptes donnés
            </button>
          </form>
          <form method="get" action="/api/meta/connexion">
            <button type="submit" className={classeBouton('secondaire')}>
              <Icone nom="cycle" />
              Reconnecter
            </button>
          </form>
          <form action={deconnecterMeta}>
            <button type="submit" className={classeBouton('nu')}>
              Déconnecter
            </button>
          </form>
        </div>
      </div>
      <div className="bloc" style={{ padding: 20 }}>
        <dl className="coordonnees">
          <div>
            <dt>État</dt>
            <dd className="ligne" style={{ gap: 10 }}>
              {expiree ? (
                <Pastille genre="alerte" icone="alerte">
                  Connexion expirée
                </Pastille>
              ) : (
                <Pastille genre="ok" icone="coche">
                  Connecté
                </Pastille>
              )}
              <span>
                avec le profil {connexion.nom || connexion.meta_id}, le {dateFr(jourDe(connexion.connecte_le))}
              </span>
            </dd>
          </div>
          <div>
            <dt>Valable jusqu’au</dt>
            <dd>
              <span className="fort">{fin ? dateFr(fin) : 'Pas de date de fin donnée par Meta'}</span>
              <span className="sous petit" style={{ display: 'block' }}>
                Meta redemande ta connexion tous les 60 jours environ.
              </span>
            </dd>
          </div>
          <div>
            <dt>Demandé à Meta</dt>
            <dd>
              <ul className="pile" style={{ gap: 4, listStyle: 'none', margin: 0, padding: 0 }}>
                {PERMISSIONS.map((p) => {
                  const accordee = permissionAccordee(p, connexion.accordees)
                  return (
                    <li key={p.nom} className="ligne" style={{ gap: 8, flexWrap: 'nowrap' }}>
                      <span style={{ display: 'inline-flex', color: accordee ? 'var(--vert)' : 'var(--gris)' }}>
                        <Icone nom={accordee ? 'coche' : 'croix'} taille={16} />
                      </span>
                      <span>
                        {p.label}
                        {!accordee && <span className="sous"> (pas accordé)</span>}
                      </span>
                    </li>
                  )
                })}
              </ul>
              {manque && (
                <span className="sous petit" style={{ display: 'block', marginTop: 6 }}>
                  Pour accorder ce qui manque, clique « Modifier les comptes donnés ».
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt>Donné à Rubis</dt>
            <dd>
              <span className="fort">
                {pluriel(donnes.length, 'compte pub', 'comptes pub')}
                {bms > 0 ? ` dans ${bms}${NB}BM` : ''}, et {pluriel(pages.filter((p) => p.donnee).length, 'page', 'pages')}
              </span>
              <span className="sous petit" style={{ display: 'block' }}>
                Tout ce à quoi ton profil a accès : une seule connexion pour tous tes BM.
              </span>
              {connexion.liste_lue_le && (
                <span className="sous petit" style={{ display: 'block' }}>
                  Liste relue le {quand(connexion.liste_lue_le)}.
                </span>
              )}
            </dd>
          </div>
        </dl>
      </div>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Rubis ne fait rien sur Meta sans ton ordre.</span>
      </p>
    </section>
  )
}

// Une étape du journal des lectures, dite simplement.
function nomEtape(quoi: string) {
  const passe = quoi.match(/^(historique|heures|repartitions|journal) (\d{4}-\d{2}-\d{2}) → (\d{4}-\d{2}-\d{2})$/)
  const noms: Record<string, string> = {
    connexion: 'Connexion à Meta',
    taux: 'Taux du jour des devises',
    liste: 'Liste des comptes et des pages',
    demande_page: 'Demande d’accès à une page',
    demande_compte: 'Demande d’accès à un compte pub',
    structure: 'Campagnes, ad sets et pubs',
    recent: 'Chiffres des trois derniers jours',
    semaine: 'Chiffres de la semaine d’avant',
    totaux: 'Totaux depuis le début',
    historique: 'Chiffres par jour',
    heures: 'Chiffres heure par heure',
    repartitions: 'Âge et genre, emplacements, régions',
    journal: 'Journal des modifications',
  }
  if (passe) return `${noms[passe[1]]}, du ${dateFr(passe[2])} au ${dateFr(passe[3])}`
  return noms[quoi] ?? 'Lecture'
}

// Où en est la lecture des comptes cochés : ce qui est déjà dans Rubis, compte par compte, et ce qui n'a pas abouti.
function Lecture({ etat, comptes }: { etat: EtatLecture; comptes: CompteMeta[] }) {
  const lus = comptes.filter((c) => c.lu && c.donne)
  const nomCompte = (id: string) => comptes.find((c) => c.id === id)?.nom || id
  return (
    <section className="pile">
      <div className="ligne entre">
        <h2>Lecture</h2>
        <span className="sous">{etat.derniere ? `Dernière étape le ${quand(etat.derniere.debut)}` : 'Aucune lecture pour l’instant'}</span>
      </div>
      <p className="sous">
        Rubis lit les comptes cochés : leurs campagnes, leurs ad sets et leurs pubs ; les chiffres de chaque pub, jour par jour ; ceux de chaque campagne, heure par heure ; l’âge, le genre,
        l’emplacement et la région ; et le journal des modifications. Il remonte ensuite dans le passé, aussi loin que Meta le permet : 37 mois jour par jour, 13 mois heure par heure.
      </p>
      {lus.length === 0 ? (
        <p className="sous">Coche un compte pub : sa lecture part tout de suite.</p>
      ) : (
        <div className="bloc" style={{ padding: 20 }}>
          <dl className="coordonnees">
            <div>
              <dt>Déjà dans Rubis</dt>
              <dd>
                <span className="fort">
                  {pluriel(etat.campagnes, 'campagne', 'campagnes')}, {pluriel(etat.adsets, 'ad set', 'ad sets')}, {pluriel(etat.ads, 'pub', 'pubs')}
                </span>
                <span className="sous petit" style={{ display: 'block' }}>
                  {nombre(etat.jours)} lignes de chiffres, une par pub et par jour
                </span>
              </dd>
            </div>
            {lus.map((c) => (
              <div key={c.id}>
                <dt>{c.nom || c.id}</dt>
                <dd>
                  <span className="fort">{c.lu_le ? `Chiffres lus le ${quand(c.lu_le)}` : 'Pas encore lu'}</span>
                  <span className="sous petit" style={{ display: 'block' }}>
                    {c.historique_fini ? 'Tout son historique est lu.' : c.historique_jusqua ? `Historique lu depuis le ${dateFr(c.historique_jusqua)}. La suite arrive à chaque lecture.` : 'Son historique n’est pas encore commencé.'}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {etat.echecs.length > 0 && (
        <details className="repli">
          <summary>
            <span className="deux-lignes">
              <span className="fort">{etat.echecs.length > 1 ? `${etat.echecs.length} étapes n’ont pas abouti depuis deux jours` : 'Une étape n’a pas abouti depuis deux jours'}</span>
              <span className="sous petit">Rubis les reprend à la lecture suivante.</span>
            </span>
            <span className={classeBouton('secondaire')} aria-hidden="true">
              <span className="si-ferme">Afficher</span>
              <span className="si-ouvert">Masquer</span>
            </span>
          </summary>
          <ul className="pile" style={{ gap: 10, listStyle: 'none', margin: 0, padding: 0 }}>
            {etat.echecs.map((e) => (
              <li key={e.id} className="deux-lignes">
                <span>
                  <span className="fort">{nomEtape(e.quoi)}</span>
                  {e.compte_id ? `, ${nomCompte(e.compte_id)}` : ''}, le {quand(e.debut)}
                </span>
                <span className="sous petit" style={{ overflowWrap: 'anywhere' }}>
                  {e.etat === 'limite' ? 'Meta a demandé d’attendre.' : 'Réponse de Meta :'} {e.message}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>La lecture part toute seule, toutes les heures. Elle part aussi quand tu cliques « Lire maintenant » ou quand tu coches un compte.</span>
      </p>
    </section>
  )
}

// Tant que Rubis n'a pas sa clé chez Meta : ce qu'il faut faire, une seule fois.
function CleAbsente({ adresse }: { adresse: string }) {
  return (
    <section className="pile">
      <h2>Rubis n’a pas encore sa clé chez Meta</h2>
      <p className="sous">Rubis a besoin de sa propre application chez Meta. Elle se crée une seule fois, avec ton compte Meta.</p>
      <ol className="pile" style={{ gap: 14, margin: 0, paddingLeft: 22 }}>
        <li>
          <span className="fort">Chez Meta, crée l’application « Rubis ».</span>
          <span className="sous" style={{ display: 'block' }}>
            Elle demande une adresse de retour. Donne-lui celle-ci, à l’identique :
          </span>
          <span className="ligne" style={{ gap: 10, marginTop: 4 }}>
            <span className="fort" style={{ overflowWrap: 'anywhere' }}>
              {adresse}
            </span>
            <span style={{ display: 'inline-flex' }}>
              <Copier texte={adresse} label="Copier" />
            </span>
          </span>
          <span style={{ display: 'block', marginTop: 8 }}>
            <a href="https://developers.facebook.com/apps/" target="_blank" rel="noreferrer" className={classeBouton('secondaire')}>
              Ouvrir Meta for Developers
            </a>
          </span>
        </li>
        <li>
          <span className="fort">Sur Hostinger, ajoute trois variables d’environnement au site, puis redéploie.</span>
          <span className="sous" style={{ display: 'block' }}>
            META_APP_ID : l’identifiant de l’application. META_APP_SECRET : sa clé secrète. META_CONFIG_ID : l’identifiant de la configuration « Rubis », créée chez Meta dans Facebook Login for Business. Elles ne
            s’écrivent nulle part ailleurs.
          </span>
        </li>
        <li>
          <span className="fort">Reviens ici.</span>
          <span className="sous" style={{ display: 'block' }}>
            Le bouton « Connecter Meta » remplace ces étapes.
          </span>
        </li>
      </ol>
    </section>
  )
}

// La clé de Meta est là, mais pas celle de la base : sans elle, Rubis ne peut pas garder la connexion.
function CleBaseAbsente() {
  return (
    <section className="pile">
      <h2>Il manque la clé secrète de Supabase</h2>
      <p className="sous">Sur Hostinger, ajoute la variable d’environnement SUPABASE_SECRET_KEY au site, puis redéploie. Sans elle, Rubis ne peut pas garder la connexion à Meta.</p>
    </section>
  )
}

function PasConnecte() {
  const secret = formeSecretMeta()
  return (
    <section className="pile">
      <h2>Connexion</h2>
      <p className="sous">Une seule connexion, avec ton profil Facebook : elle donne à Rubis les comptes pub et les pages auxquels tu as accès. Tu choisis ensuite ce que Rubis lit.</p>
      {!secret.attendue && (
        <Message genre="erreur">
          La clé secrète posée sur Hostinger (META_APP_SECRET) fait {secret.longueur} caractères. Celle que Meta donne en fait 32, chiffres et lettres de a à f. Recolle-la, enregistre, puis reviens ici.
        </Message>
      )}
      <div className="bloc pile" style={{ padding: 20 }}>
        <span className="fort">Rubis demandera à Meta</span>
        <ul className="pile" style={{ gap: 4, listStyle: 'none', margin: 0, padding: 0 }}>
          {PERMISSIONS.map((p) => (
            <li key={p.nom} className="ligne" style={{ gap: 8, flexWrap: 'nowrap' }}>
              <span style={{ display: 'inline-flex', color: 'var(--gris)' }}>
                <Icone nom="coche" taille={16} />
              </span>
              {p.label}
            </li>
          ))}
        </ul>
        <form method="get" action="/api/meta/connexion">
          <button type="submit" className={classeBouton('principal')}>
            Connecter Meta
          </button>
        </form>
      </div>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Rubis ne fait rien sur Meta sans ton ordre.</span>
      </p>
    </section>
  )
}

// La connexion de Rubis à mes comptes pub Meta : la clé, la connexion, les comptes et les pages que Rubis lit.
export default async function Meta({ searchParams }: { searchParams: Promise<{ etat?: string }> }) {
  const [{ etat }, connexion, comptes, pages, comptesPub, adresse, lecture, clientsListe] = await Promise.all([searchParams, lireConnexionMeta(), listerComptesMeta(), listerPagesMeta(), listerComptesPub(), adresseRetourMeta(), lireEtatLecture(), listerClientsCourts()])
  const pret = metaPret() && adminPret()
  const devisesLues = [...new Set(comptes.filter((c) => c.lu && c.devise && c.devise !== 'USD').map((c) => c.devise))]
  const [marche, periodes] = await Promise.all([derniersTaux(devisesLues), listerPeriodesTaux()])
  // Le taux qui compte aujourd'hui : ma période en cours, sinon le marché.
  const tauxDuJour = new Map<string, DernierTaux>()
  for (const devise of devisesLues) {
    const mienne = periodes.find((p) => p.devise === devise && p.depuis <= aujourdhui())
    const m = marche.get(devise)
    if (mienne) tauxDuJour.set(devise, { devise, jour: aujourdhui(), valeur_dollar: mienne.valeur_dollar, mien: true })
    else if (m) tauxDuJour.set(devise, m)
  }
  // La date du jour se lit après les données : la page dépend de la personne connectée.
  const jour = aujourdhui()
  const message = etat ? MESSAGES[etat] : undefined
  // Mes comptes pub de Rubis sur Meta, encore ouverts : ceux qu'on peut relier.
  const rubis = comptesPub
    .filter((c) => c.plateforme === 'Meta' && !c.ferme_le)
    .map((c) => ({ id: c.id, label: `${c.nom} (${c.devise}${c.taux_dollar ? `, ${taux(c.taux_dollar)} pour 1 $` : ''})` }))
  return (
    <>
      <Entete
        retour={{ href: '/mes-informations', label: 'Mes informations' }}
        titre="Meta"
        sous="La connexion de Rubis à tes comptes pub Meta : ce qu’il lit, et pour quels comptes."
        actions={
          pret && connexion ? (
            <form action={lireMaintenantMeta}>
              <button type="submit" className={classeBouton('secondaire')}>
                <Icone nom="cycle" />
                Lire maintenant
              </button>
            </form>
          ) : undefined
        }
      />
      {message && <Message genre={message.genre}>{message.texte}</Message>}
      {!metaPret() ? (
        <CleAbsente adresse={adresse} />
      ) : !adminPret() ? (
        <CleBaseAbsente />
      ) : !connexion ? (
        <PasConnecte />
      ) : (
        <>
          <RappelConnexionMeta expire={connexion.expire_le} jour={jour} />
          <Connexion connexion={connexion} comptes={comptes} pages={pages} jour={jour} />
          <Comptes comptes={comptes} rubis={rubis} tauxDuJour={tauxDuJour} />
          <TauxDevises devises={devisesLues} periodes={periodes} marche={marche} />
          <Pages pages={pages} clients={clientsListe} />
          <Lecture etat={lecture} comptes={comptes} />
          <section className="pile">
            <h2>Application Meta</h2>
            <div className="bloc" style={{ padding: 20 }}>
              <dl className="coordonnees">
                <div>
                  <dt>Identifiant et clé secrète</dt>
                  <dd>
                    <Pastille genre="ok" icone="coche">
                      Dans les variables d’environnement
                    </Pastille>
                  </dd>
                </div>
                <div>
                  <dt>Adresse de retour</dt>
                  <dd className="ligne" style={{ gap: 10 }}>
                    <span style={{ overflowWrap: 'anywhere' }}>{adresse}</span>
                    <span style={{ display: 'inline-flex' }}>
                      <Copier texte={adresse} label="Copier" />
                    </span>
                  </dd>
                </div>
              </dl>
            </div>
          </section>
        </>
      )}
    </>
  )
}

// Mes taux par devise : ils comptent du jour « depuis » jusqu'au taux suivant. Sans taux à moi, c'est le taux du marché du jour.
function TauxDevises({ devises, periodes, marche }: { devises: string[]; periodes: PeriodeTaux[]; marche: Map<string, DernierTaux> }) {
  if (devises.length === 0) return null
  return (
    <section className="pile">
      <h2>Taux des devises</h2>
      <p className="sous">
        Tes dépenses qui ne sont pas en dollars se convertissent jour par jour. Un jour couvert par un de tes taux prend ton taux ; sinon, il prend le taux du marché de ce jour-là, que Rubis charge tout seul. Un nouveau taux
        s’ajoute avec sa date de début : les jours d’avant gardent le leur.
      </p>
      {devises.map((devise) => {
        const unite = uniteDevise(devise)
        const miennes = periodes.filter((p) => p.devise === devise)
        const m = marche.get(devise)
        return (
          <div key={devise} className="bloc pile" style={{ padding: 20 }}>
            <div className="ligne entre" style={{ alignItems: 'baseline' }}>
              <h3>
                {devise} : 1 {unite} en dollars
              </h3>
              <span className="sous petit">{m ? `Marché le ${dateFr(m.jour)} : ${valeurCourte(m)} $` : 'Taux du marché en cours de chargement'}</span>
            </div>
            {miennes.length === 0 ? (
              <p className="sous">Aucun taux à toi : tous les jours prennent le taux du marché.</p>
            ) : (
              <div className="tableau">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Depuis le</th>
                      <th scope="col">Jusqu’au</th>
                      <th scope="col" className="num">
                        1 {unite} =
                      </th>
                      <th scope="col">
                        <span className="hors-ecran">Retirer</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {miennes.map((p, i) => (
                      <tr key={p.depuis}>
                        <td>{dateFr(p.depuis)}</td>
                        <td>{i === 0 ? <span className="sous">Aujourd’hui</span> : dateFr(ajouterJours(miennes[i - 1].depuis, -1))}</td>
                        <td className="num fort">{String(Number(p.valeur_dollar.toPrecision(6))).replace('.', ',')} $</td>
                        <td className="droite">
                          <form action={supprimerTauxPeriode}>
                            <input type="hidden" name="devise" value={devise} />
                            <input type="hidden" name="depuis" value={p.depuis} />
                            <button type="submit" className={classeBouton('nu')}>
                              Retirer
                            </button>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <form action={ajouterTauxPeriode} className="ligne" style={{ alignItems: 'end' }}>
              <input type="hidden" name="devise" value={devise} />
              <div className="champ court">
                <label htmlFor={`depuis-${devise}`}>Depuis le</label>
                <input id={`depuis-${devise}`} name="depuis" type="date" required />
              </div>
              <div className="champ court">
                <label htmlFor={`valeur-${devise}`}>1 {unite} = (en $)</label>
                <input id={`valeur-${devise}`} name="valeur" inputMode="decimal" autoComplete="off" placeholder="ex. 0,012" required />
              </div>
              <button type="submit" className={classeBouton('principal')}>
                Ajouter ce taux
              </button>
            </form>
          </div>
        )
      })}
    </section>
  )
}
