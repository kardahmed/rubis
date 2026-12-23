import type { Metadata } from 'next'
import Link from 'next/link'
import { ChoixCompteRubis } from '@/components/ChoixCompteRubis'
import { Copier } from '@/components/Copier'
import { Pastille } from '@/components/pastilles'
import { Entete, Icone, Message, classeBouton, type NomIcone } from '@/components/ui'
import { dateFr, jourDe } from '@/lib/calculs'
import { listerComptesPub } from '@/lib/donnees'
import { adresseRetourTiktok, campagnesARelierTiktok, etatCompteTiktok, lireConnexionTiktok, lireEtatLectureTiktok, listerComptesTiktok, type CompteTiktok, type ConnexionTiktok, type EtatLectureTiktok } from '@/lib/donnees-tiktok'
import { nombre } from '@/lib/format'
import { adminPret } from '@/lib/supabase/admin'
import { DROITS_TIKTOK, tiktokPret } from '@/lib/tiktok-cle'
import { basculerCompteTiktok, deconnecterTiktok, lireMaintenantTiktok, relierCompteTiktok } from './actions'

export const metadata: Metadata = { title: 'TikTok' }

const NB = ' '
const HEURE = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit' })
// Un instant de la base, à l'heure d'Algérie : « 06/12/2026 à 14 h 00 ».
const quand = (instant: string) => `${dateFr(jourDe(instant))} à ${HEURE.format(new Date(instant)).replace(':', `${NB}h${NB}`)}`
const pluriel = (n: number, un: string, plusieurs: string) => `${n}${NB}${n > 1 ? plusieurs : un}`

// Ce qui vient de se passer, dit en une phrase en haut de la page.
const MESSAGES: Record<string, { genre: 'ok' | 'erreur'; texte: string }> = {
  ok: { genre: 'ok', texte: 'TikTok est connecté. Coche les comptes pub que Rubis doit lire.' },
  liste: { genre: 'erreur', texte: 'TikTok est connecté, mais la liste de tes comptes n’a pas pu être lue. Clique « Lire maintenant ».' },
  lecture: { genre: 'ok', texte: 'La lecture est lancée. Elle continue toute seule : recharge la page dans une minute pour voir où elle en est.' },
  deconnecte: { genre: 'ok', texte: 'TikTok est déconnecté. Rubis ne lit plus rien.' },
  refus: { genre: 'erreur', texte: 'La fenêtre de TikTok a été fermée sans accepter. Rien n’a changé.' },
  expire: { genre: 'erreur', texte: 'La demande a expiré avant le retour de TikTok. Recommence.' },
  reconnecter: { genre: 'erreur', texte: 'TikTok a fermé la connexion. Clique « Reconnecter ».' },
  attendre: { genre: 'erreur', texte: 'TikTok demande d’attendre un peu avant la prochaine lecture. Réessaie dans quelques minutes.' },
  deja: { genre: 'erreur', texte: 'Ce compte pub de Rubis est déjà relié à un autre compte de TikTok.' },
  cle: { genre: 'erreur', texte: 'Il manque la clé de Rubis chez TikTok. Les étapes sont juste en dessous.' },
  secret: { genre: 'erreur', texte: 'TikTok refuse la clé de Rubis. Sur Hostinger, vérifie TIKTOK_APP_ID et TIKTOK_APP_SECRET, enregistre, puis clique « Connecter TikTok ».' },
  erreur: { genre: 'erreur', texte: 'Ça n’a pas abouti. Réessaie.' },
}

const ICONE_ETAT: Record<string, NomIcone> = { ok: 'coche', attention: 'horloge', alerte: 'alerte', discret: 'croix' }

// Les comptes rangés par Business Center : celui où Rubis lit déjà un compte d'abord ; les comptes sans Business Center à la fin.
type Groupe = { id: string; nom: string; comptes: CompteTiktok[] }
function rangerParBc(comptes: CompteTiktok[]): Groupe[] {
  const groupes = new Map<string, Groupe>()
  for (const c of comptes) {
    const g = groupes.get(c.bc_id) ?? { id: c.bc_id, nom: c.bc_nom, comptes: [] }
    g.comptes.push(c)
    groupes.set(c.bc_id, g)
  }
  const lus = (g: Groupe) => g.comptes.filter((c) => c.lu).length
  return [...groupes.values()].sort((a, b) => Number(a.id === '') - Number(b.id === '') || lus(b) - lus(a) || b.comptes.length - a.comptes.length || a.nom.localeCompare(b.nom))
}

function TableComptes({ comptes, rubis }: { comptes: CompteTiktok[]; rubis: { id: string; label: string }[] }) {
  return (
    <div className="tableau bloc">
      <table style={{ minWidth: 760 }}>
        <thead>
          <tr>
            <th scope="col" className="case">
              <span className="hors-ecran">Lu par Rubis</span>
            </th>
            <th scope="col">Compte pub sur TikTok</th>
            <th scope="col">Devise</th>
            <th scope="col">État sur TikTok</th>
            <th scope="col" className="droite">
              Dernière lecture
            </th>
          </tr>
        </thead>
        <tbody>
          {comptes.map((c) => {
            const etat = etatCompteTiktok(c.etat)
            const cochable = c.donne && etat.lisible
            return (
              <tr key={c.id}>
                <td className="case">
                  <form action={basculerCompteTiktok}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="lu" value={c.lu ? '0' : '1'} />
                    <button type="submit" role="switch" aria-checked={c.lu} aria-label={`Rubis lit ${c.nom || c.id}`} className="commutateur" disabled={!cochable && !c.lu} />
                  </form>
                </td>
                <td>
                  <div className="deux-lignes">
                    <span className="fort">{c.nom || 'Sans nom'}</span>
                    <span className="sous petit">{c.id}</span>
                    {/* Deux comptes de Rubis pouvaient correspondre : Rubis demande lequel (sinon il relie tout seul). */}
                    {c.lu && !c.compte_pub_id && (
                      <span className="pile" style={{ gap: 4, marginTop: 6 }}>
                        <span className="sous petit">Quel compte pub de Rubis est celui-ci ?</span>
                        <ChoixCompteRubis id={c.id} valeur="" comptes={rubis} action={relierCompteTiktok} />
                      </span>
                    )}
                  </div>
                </td>
                <td>{c.devise || <span className="sous">—</span>}</td>
                <td>
                  {c.donne ? (
                    <Pastille genre={etat.ton} icone={ICONE_ETAT[etat.ton]}>
                      {etat.label}
                    </Pastille>
                  ) : (
                    <Pastille genre="discret" icone="croix">
                      Plus donné par TikTok
                    </Pastille>
                  )}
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

function TitreBc({ groupe }: { groupe: Groupe }) {
  const lus = groupe.comptes.filter((c) => c.lu).length
  return (
    <div className="ligne entre" style={{ alignItems: 'baseline' }}>
      <div className="ligne" style={{ alignItems: 'baseline', gap: 10 }}>
        <h3>{groupe.id ? groupe.nom || 'Business Center sans nom' : 'Comptes sans Business Center'}</h3>
        <span className="sous petit">
          {groupe.id ? `Business Center ${groupe.id}, ` : ''}
          {pluriel(groupe.comptes.length, 'compte pub', 'comptes pub')}
        </span>
      </div>
      <span className="sous petit">{lus ? pluriel(lus, 'compte lu', 'comptes lus') : 'Aucun compte lu'}</span>
    </div>
  )
}

function Comptes({ comptes, rubis }: { comptes: CompteTiktok[]; rubis: { id: string; label: string }[] }) {
  const groupes = rangerParBc(comptes)
  const lus = comptes.filter((c) => c.lu).length
  return (
    <section className="pile">
      <div className="ligne entre">
        <h2>Comptes pub lus par Rubis</h2>
        <span className="sous">
          {pluriel(lus, 'compte lu', 'comptes lus')} sur {comptes.length}
        </span>
      </div>
      <p className="sous">Coche les comptes que Rubis doit lire. Il relie tout seul chaque compte coché à ton compte pub Rubis du même nom, et le crée s’il n’existe pas.</p>
      {groupes.length === 0 ? (
        <p className="sous">TikTok n’a donné aucun compte pub à cette connexion. Clique « Modifier les comptes donnés ».</p>
      ) : (
        groupes.map((g) => (
          <div className="pile" key={g.id || 'sans'}>
            <TitreBc groupe={g} />
            <TableComptes comptes={g.comptes} rubis={rubis} />
          </div>
        ))
      )}
    </section>
  )
}

function Connexion({ connexion, comptes }: { connexion: ConnexionTiktok; comptes: CompteTiktok[] }) {
  const donnes = comptes.filter((c) => c.donne)
  const bcs = new Set(donnes.filter((c) => c.bc_id).map((c) => c.bc_id)).size
  return (
    <section className="pile">
      <div className="ligne entre">
        <h2>Connexion</h2>
        <div className="ligne">
          {/* Des formulaires, pas des liens : le départ vers TikTok est une vraie navigation du navigateur, jamais un préchargement. */}
          <form method="get" action="/api/tiktok/connexion">
            <button type="submit" className={classeBouton('secondaire')}>
              <Icone nom="crayon" />
              Modifier les comptes donnés
            </button>
          </form>
          <form method="get" action="/api/tiktok/connexion">
            <button type="submit" className={classeBouton('secondaire')}>
              <Icone nom="cycle" />
              Reconnecter
            </button>
          </form>
          <form action={deconnecterTiktok}>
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
              <Pastille genre="ok" icone="coche">
                Connecté
              </Pastille>
              <span>{connexion.nom ? `avec le compte TikTok for Business de ${connexion.nom}` : `le ${dateFr(jourDe(connexion.connecte_le))}`}</span>
            </dd>
          </div>
          <div>
            <dt>Valable jusqu’au</dt>
            <dd>
              <span className="fort">Pas de date de fin</span>
              <span className="sous petit" style={{ display: 'block' }}>
                TikTok garde la connexion tant que tu ne la retires pas.
              </span>
            </dd>
          </div>
          <div>
            <dt>Demandé à TikTok</dt>
            <dd>
              <ul className="pile" style={{ gap: 4, listStyle: 'none', margin: 0, padding: 0 }}>
                {DROITS_TIKTOK.map((d) => (
                  <li key={d} className="ligne" style={{ gap: 8, flexWrap: 'nowrap' }}>
                    <span style={{ display: 'inline-flex', color: 'var(--vert)' }}>
                      <Icone nom="coche" taille={16} />
                    </span>
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
          <div>
            <dt>Donné à Rubis</dt>
            <dd>
              <span className="fort">
                {pluriel(donnes.length, 'compte pub', 'comptes pub')}
                {bcs > 0 ? ` dans ${pluriel(bcs, 'Business Center', 'Business Centers')}` : ''}
              </span>
              <span className="sous petit" style={{ display: 'block' }}>
                Pour en donner d’autres, clique « Modifier les comptes donnés ».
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
        <span>Rubis ne fait rien sur TikTok sans ton ordre. Ce qu’il crée part en pause : rien ne dépense tant que tu ne l’allumes pas.</span>
      </p>
    </section>
  )
}

// Une étape du journal des lectures, dite simplement.
function nomEtape(quoi: string) {
  const passe = quoi.match(/^historique (\d{4}-\d{2}-\d{2}) → (\d{4}-\d{2}-\d{2})$/)
  if (passe) return `Chiffres par jour, du ${dateFr(passe[1])} au ${dateFr(passe[2])}`
  const noms: Record<string, string> = {
    connexion: 'Connexion à TikTok',
    liste: 'Liste des comptes pub',
    structure: 'Campagnes, ad groups et pubs',
    recent: 'Chiffres des trois derniers jours',
    totaux: 'Totaux depuis le début',
    repartitions: 'Âge et genre, régions, emplacements',
    envoi: 'Envoi d’une campagne du plan',
    pubs: 'Création des pubs',
    publication: 'Publication d’une campagne',
    suppression: 'Suppression d’un brouillon',
  }
  return noms[quoi] ?? 'Lecture'
}

// « Benzamia Promotion et INNOVIM ».
const direListe = (noms: string[]) => (noms.length <= 1 ? (noms[0] ?? '') : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`)

// Où en est la lecture des comptes cochés : ce qui est déjà dans Rubis, compte par compte, et ce qui n'a pas abouti.
function Lecture({ etat, comptes, aRelier }: { etat: EtatLectureTiktok; comptes: CompteTiktok[]; aRelier: { n: number; clients: string[] } }) {
  const lus = comptes.filter((c) => c.lu && c.donne)
  const nomCompte = (id: string) => comptes.find((c) => c.id === id)?.nom || id
  return (
    <section className="pile">
      <div className="ligne entre">
        <h2>Lecture</h2>
        <span className="sous">{etat.derniere ? `Dernière étape le ${quand(etat.derniere.debut)}` : 'Aucune lecture pour l’instant'}</span>
      </div>
      <p className="sous">
        Rubis lit les comptes cochés : leurs campagnes, leurs ad groups et leurs pubs ; les chiffres de chaque pub, jour par jour ; l’âge, le genre, la région et l’emplacement. Il remonte ensuite dans le passé,
        aussi loin que TikTok le permet.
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
                  {pluriel(etat.campagnes, 'campagne', 'campagnes')}, {pluriel(etat.adgroups, 'ad group', 'ad groups')}, {pluriel(etat.ads, 'pub', 'pubs')}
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
            {aRelier.n > 0 && (
              <div>
                <dt>Campagnes entrées à la main</dt>
                <dd className="ligne entre" style={{ gap: 12, alignItems: 'center' }}>
                  <span className="deux-lignes">
                    <span className="fort">{aRelier.n > 1 ? `${aRelier.n} campagnes TikTok à relier` : '1 campagne TikTok à relier'}</span>
                    <span className="sous petit">{direListe(aRelier.clients)} : reliées à leur campagne chez TikTok, leurs cases vides se remplissent.</span>
                  </span>
                  <Link href="/mes-informations/tiktok/relier" className={classeBouton('secondaire')}>
                    Les relier
                  </Link>
                </dd>
              </div>
            )}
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
                  {e.etat === 'limite' ? 'TikTok a demandé d’attendre.' : 'Réponse de TikTok :'} {e.message}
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

// Tant que Rubis n'a pas sa clé chez TikTok : ce qu'il faut faire, une seule fois.
function CleAbsente({ adresse }: { adresse: string }) {
  return (
    <section className="pile">
      <h2>Rubis n’a pas encore sa clé chez TikTok</h2>
      <p className="sous">Rubis a besoin de sa propre application chez TikTok. Elle se crée une seule fois, avec ton compte TikTok for Business, puis TikTok la valide.</p>
      <ol className="pile" style={{ gap: 14, margin: 0, paddingLeft: 22 }}>
        <li>
          <span className="fort">Chez TikTok, crée l’application « Rubis » et attends sa validation.</span>
          <span className="sous" style={{ display: 'block' }}>
            TikTok valide d’abord ton compte développeur, puis l’application. Elle demande une adresse de retour : donne-lui celle-ci, à l’identique :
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
            <a href="https://business-api.tiktok.com/portal/apps" target="_blank" rel="noreferrer" className={classeBouton('secondaire')}>
              Ouvrir le portail TikTok
            </a>
          </span>
        </li>
        <li>
          <span className="fort">Sur Hostinger, ajoute deux variables d’environnement au site, puis redéploie.</span>
          <span className="sous" style={{ display: 'block' }}>
            TIKTOK_APP_ID : l’App ID de l’application. TIKTOK_APP_SECRET : son Secret. Tu les trouves dans « My Apps » du portail, une fois l’application validée. Elles ne s’écrivent nulle part ailleurs.
          </span>
        </li>
        <li>
          <span className="fort">Reviens ici.</span>
          <span className="sous" style={{ display: 'block' }}>
            Le bouton « Connecter TikTok » remplace ces étapes.
          </span>
        </li>
      </ol>
    </section>
  )
}

function PasConnecte() {
  return (
    <section className="pile">
      <h2>Connexion</h2>
      <p className="sous">Une seule connexion, avec ton compte TikTok for Business : dans la fenêtre de TikTok, tu choisis les comptes pub que tu donnes à Rubis. Tu choisis ensuite ceux qu’il lit.</p>
      <div className="bloc pile" style={{ padding: 20 }}>
        <span className="fort">Rubis demandera à TikTok</span>
        <ul className="pile" style={{ gap: 4, listStyle: 'none', margin: 0, padding: 0 }}>
          {DROITS_TIKTOK.map((d) => (
            <li key={d} className="ligne" style={{ gap: 8, flexWrap: 'nowrap' }}>
              <span style={{ display: 'inline-flex', color: 'var(--gris)' }}>
                <Icone nom="coche" taille={16} />
              </span>
              {d}
            </li>
          ))}
        </ul>
        <form method="get" action="/api/tiktok/connexion">
          <button type="submit" className={classeBouton('principal')}>
            Connecter TikTok
          </button>
        </form>
      </div>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Rubis ne fait rien sur TikTok sans ton ordre. Ce qu’il crée part en pause : rien ne dépense tant que tu ne l’allumes pas.</span>
      </p>
    </section>
  )
}

// La connexion de Rubis à mes comptes pub TikTok (maquette validée le 21/12/2026) : la clé, la connexion, les comptes lus.
// Sans la clé, la page ne lit rien dans la base : elle montre seulement les étapes.
export default async function TikTok({ searchParams }: { searchParams: Promise<{ etat?: string }> }) {
  const [{ etat }, adresse] = await Promise.all([searchParams, adresseRetourTiktok()])
  const pret = tiktokPret() && adminPret()
  // La base doit avoir ses tables TikTok : tant que sa mise à jour n'est pas passée, la page le dit au lieu de tomber.
  const lu = pret ? await Promise.all([lireConnexionTiktok(), listerComptesTiktok(), lireEtatLectureTiktok(), listerComptesPub(), campagnesARelierTiktok()]).catch(() => null) : null
  const baseManquante = pret && !lu
  const [connexion, comptes, lecture, comptesPub, aRelier] = lu ?? [null, [], null, [], { n: 0, clients: [] }]
  const relies = etat?.match(/^relies-(\d+)$/)
  const message = relies
    ? { genre: 'ok' as const, texte: `${Number(relies[1]) > 1 ? `${relies[1]} campagnes reliées` : 'Une campagne reliée'} à TikTok. Leurs chiffres viennent maintenant de TikTok, à chaque lecture.` }
    : etat
      ? MESSAGES[etat]
      : undefined
  // Mes comptes pub de Rubis sur TikTok, encore ouverts : ceux qu'on peut relier.
  const rubis = comptesPub.filter((c) => c.plateforme === 'TikTok' && !c.ferme_le).map((c) => ({ id: c.id, label: `${c.nom} (${c.devise})` }))
  return (
    <>
      <Entete
        retour={{ href: '/mes-informations', label: 'Mes informations' }}
        titre="TikTok"
        sous="La connexion de Rubis à tes comptes pub TikTok : ce qu’il lit, ce qu’il crée, et pour quels comptes."
        actions={
          pret && connexion ? (
            <form action={lireMaintenantTiktok}>
              <button type="submit" className={classeBouton('secondaire')}>
                <Icone nom="cycle" />
                Lire maintenant
              </button>
            </form>
          ) : undefined
        }
      />
      {message && <Message genre={message.genre}>{message.texte}</Message>}
      {!tiktokPret() ? (
        <CleAbsente adresse={adresse} />
      ) : !adminPret() ? (
        <section className="pile">
          <h2>Il manque la clé secrète de Supabase</h2>
          <p className="sous">Sur Hostinger, ajoute la variable d’environnement SUPABASE_SECRET_KEY au site, puis redéploie. Sans elle, Rubis ne peut pas garder la connexion à TikTok.</p>
        </section>
      ) : baseManquante ? (
        <section className="pile">
          <h2>La base de Rubis n’est pas encore prête pour TikTok</h2>
          <p className="sous">La clé de Rubis chez TikTok est bien posée. Il reste à mettre à jour la base de Rubis : le bouton « Connecter TikTok » apparaîtra ensuite ici.</p>
        </section>
      ) : !connexion ? (
        <PasConnecte />
      ) : (
        <>
          <Connexion connexion={connexion} comptes={comptes} />
          <Comptes comptes={comptes} rubis={rubis} />
          {lecture && <Lecture etat={lecture} comptes={comptes} aRelier={aRelier} />}
          <section className="pile">
            <h2>Application TikTok</h2>
            <div className="bloc" style={{ padding: 20 }}>
              <dl className="coordonnees">
                <div>
                  <dt>App ID et Secret</dt>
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
