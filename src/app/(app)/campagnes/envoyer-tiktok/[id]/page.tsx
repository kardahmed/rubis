import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BudgetJourMeta } from '@/components/BudgetJourMeta'
import { BoutonEnvoiMeta, ReponseIci } from '@/components/EnvoiMeta'
import { Pastille } from '@/components/pastilles'
import { PhotoPage } from '@/components/PhotoPage'
import { NomCampagne } from '@/components/plan'
import { Entete, Message, classeBouton } from '@/components/ui'
import { nomAdSet } from '@/lib/ads'
import { nomBudget } from '@/lib/budgets'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { estIdentifiant } from '@/lib/donnees'
import { budgetParJour } from '@/lib/donnees-envoi'
import { adsAEnvoyerTiktok, lireContexteEnvoiTiktok, type ContexteEnvoiTiktok } from '@/lib/donnees-envoi-tiktok'
import { jetonTiktok } from '@/lib/donnees-tiktok'
import { ICONE_DIFFUSION, uniteDevise } from '@/lib/meta-libelles'
import { utilisateur } from '@/lib/supabase/server'
import {
  creesParRubis,
  diffusionTiktok,
  lienAdsManagerTiktok,
  lireEtatSurTiktok,
  listerIdentitesTiktok,
  manqueAdTiktok,
  minimumJourTiktok,
  nomGenreIdentite,
  preparerEnvoiTiktok,
  reglageTiktok,
  STRATEGIES_TIKTOK,
  uniteEnchereTiktok,
  verifierPublicationTiktok,
  type EtatSurTiktok,
  type IdentiteTiktok,
  type ReglageTiktok,
} from '@/lib/tiktok-envoi'
import { creerAdGroupsATiktok, creerPubsATiktok, envoyerATiktok, publierATiktok, supprimerBrouillonTiktok } from '../actions'

export const metadata: Metadata = { title: 'Envoyer à TikTok' }

const MESSAGES: Record<string, { genre: 'ok' | 'erreur'; texte: string }> = {
  brouillon_supprime: { genre: 'ok', texte: 'Le brouillon est supprimé sur TikTok. La campagne repart du plan tel qu’il est : vérifie-la, puis renvoie-la.' },
  envoye: { genre: 'ok', texte: 'La campagne, ses ad sets et ses pubs sont créés sur TikTok, en brouillon. Rien ne diffuse : vérifie-les dans TikTok, puis publie.' },
  pubs_ok: { genre: 'ok', texte: 'Les pubs sont créées sur TikTok, en brouillon. Rien ne diffuse tant que tu ne publies pas.' },
  pubs: { genre: 'erreur', texte: 'Une partie des pubs n’a pas été créée sur TikTok. Corrige l’ad, puis reclique « Créer les pubs sur TikTok ».' },
  publiee: { genre: 'ok', texte: 'La campagne est publiée sur TikTok : elle diffuse, et ton client la voit dans son espace.' },
  publication: { genre: 'erreur', texte: 'TikTok a refusé une partie de la publication. La campagne reste éteinte.' },
  partiel: { genre: 'erreur', texte: 'La campagne est créée sur TikTok en brouillon, mais TikTok a refusé un ad set. Corrige la cause, puis crée-le depuis cette page.' },
  refus: { genre: 'erreur', texte: 'TikTok a refusé la création. Rien n’a été créé.' },
  deja: { genre: 'erreur', texte: 'Cette campagne est déjà sur TikTok.' },
  compte: { genre: 'erreur', texte: 'Le compte pub de cette campagne n’est relié à aucun compte de TikTok lu par Rubis.' },
  reconnecter: { genre: 'erreur', texte: 'TikTok a fermé la connexion. Reconnecte TikTok, puis recommence.' },
  bloque: { genre: 'erreur', texte: 'Cette campagne ne peut pas encore être envoyée. La raison est juste en dessous.' },
  identite: { genre: 'erreur', texte: 'Choisis le compte TikTok de la pub.' },
  budget: { genre: 'erreur', texte: 'Écris un budget par jour plus grand que zéro.' },
  minimum: { genre: 'erreur', texte: 'Le budget par jour est sous le minimum de TikTok pour une campagne.' },
  enchere: { genre: 'erreur', texte: 'Donne le coût par résultat cible, ou choisis « Coût le plus bas ».' },
  erreur: { genre: 'erreur', texte: 'Ça n’a pas abouti. Réessaie.' },
}

// Le compte TikTok de la pub : ceux déjà rattachés à ce client d'abord. Aucun encore : ceux qui ne servent à aucun client
// se proposent, et celui choisi se rattache à ce client à l'envoi. Ceux d'un autre client ne se proposent pas.
type CarteIdentite = IdentiteTiktok & { duClient: boolean }
function cartesIdentites(liste: IdentiteTiktok[], ctx: ContexteEnvoiTiktok) {
  const utilisables = liste.filter((x) => x.video)
  const siens = new Set(ctx.duClient.map((x) => x.id))
  return {
    duClient: utilisables.filter((x) => siens.has(x.id)).map((x) => ({ ...x, duClient: true })),
    libres: utilisables.filter((x) => !siens.has(x.id) && !ctx.autresClients.has(x.id)).map((x) => ({ ...x, duClient: false })),
    sansVideo: liste.filter((x) => !x.video && !ctx.autresClients.has(x.id)).map((x) => x.nom || x.id),
  }
}

const CartesIdentites = ({ liste }: { liste: CarteIdentite[] }) => (
  <div className="choix-pages">
    {liste.map((x, i) => (
      <label key={`${x.genre}:${x.id}`} className="choix-page">
        <input type="radio" name="identite" value={`${x.genre}|${x.id}`} required defaultChecked={liste.length === 1 && i === 0} />
        <PhotoPage photo={x.photo} nom={x.nom} taille={40} />
        <span className="deux-lignes">
          <span className="fort">{x.nom || x.id}</span>
          <span className="petit sous">{x.duClient ? 'Compte TikTok du client' : nomGenreIdentite(x.genre)}</span>
        </span>
      </label>
    ))}
  </div>
)

function ChoixIdentite({ cartes, client, refus }: { cartes: ReturnType<typeof cartesIdentites>; client: string; refus: string }) {
  return (
    <fieldset className="champ" style={{ flexBasis: '100%', border: 0, padding: 0, margin: 0, gap: 10 }}>
      <legend className="etiquette-champ">Compte TikTok de la pub ({client})</legend>
      {refus ? (
        <span className="petit sous">TikTok n’a pas donné ses comptes TikTok : {refus.replace(/\.\s*$/, '')}. Recharge la page.</span>
      ) : cartes.duClient.length > 0 ? (
        <CartesIdentites liste={cartes.duClient} />
      ) : cartes.libres.length > 0 ? (
        <>
          <span className="petit sous">Aucun compte TikTok n’est encore rattaché à {client}. Choisis le sien : il lui sera rattaché à l’envoi.</span>
          <CartesIdentites liste={cartes.libres} />
        </>
      ) : (
        <span className="petit sous">
          Aucun compte TikTok utilisable sur ce compte pub{cartes.sansVideo.length ? ` (${cartes.sansVideo.join(', ')} n’accepte pas les vidéos envoyées depuis Rubis)` : ''}. Relie le compte TikTok de {client} à ce compte pub dans TikTok, puis recharge la page.
        </span>
      )}
    </fieldset>
  )
}

// Les ads du plan qui deviendront des pubs, et ce qui manque à ceux qui ne sont pas prêts.
function PubsDuPlan({ ads, reglage }: { ads: ReturnType<typeof adsAEnvoyerTiktok>; reglage: ReglageTiktok | null }) {
  if (ads.length === 0) return <p className="sous">Aucun ad dans le plan de cette campagne.</p>
  return (
    <div className="tableau bloc">
      <table>
        <thead>
          <tr>
            <th scope="col">Ad</th>
            <th scope="col">Texte</th>
            <th scope="col">Prêt</th>
          </tr>
        </thead>
        <tbody>
          {ads.map((x) => {
            const manque = manqueAdTiktok({ ...x, adgroup: x.adgroup ?? 'a-creer' }, reglage)
            return (
              <tr key={x.id}>
                <td style={{ overflowWrap: 'anywhere' }}>{x.nom}</td>
                <td className="sous" style={{ whiteSpace: 'pre-line', maxWidth: 360 }}>
                  {x.texte ? (x.texte.length > 140 ? `${x.texte.slice(0, 140)}…` : x.texte) : '—'}
                </td>
                <td>{manque ?? 'Oui. Le créatif est lu dans Drive à l’envoi.'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

const Etat = ({ o, masculin }: { o: { etat: string; statut: string }; masculin?: boolean }) => {
  const d = diffusionTiktok(o, masculin)
  return (
    <Pastille genre={d.ton} icone={ICONE_DIFFUSION[d.ton]}>
      {d.label}
    </Pastille>
  )
}

export default async function EnvoyerATiktok({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ etat?: string; message?: string }> }) {
  const [{ id }, { etat, message }] = await Promise.all([params, searchParams])
  if (!estIdentifiant(id)) notFound()
  const ctx = await lireContexteEnvoiTiktok(id)
  if (!ctx || ctx.campagne.plateforme !== 'TikTok') notFound()
  const { campagne: c, compte, client, budget } = ctx
  const info = etat ? MESSAGES[etat] : undefined
  const retour = { href: `/clients/${client.id}/budgets/${budget.id}`, label: `${client.nom}, ${nomBudget(budget as Parameters<typeof nomBudget>[0])}` }
  const reglage = reglageTiktok(c.objectif, c.lieu ?? '')

  const entete = <Entete titre="Envoyer à TikTok" sous={<NomCampagne nom={c.nom} />} retour={retour} />
  const bandeau = info && (
    <Message genre={info.genre}>
      {info.texte}
      {message ? (etat === 'minimum' ? ` ${message}` : ` Réponse de TikTok : ${message}`) : ''}
    </Message>
  )

  if (c.tiktok_campagne_id) {
    const { id: moi } = await utilisateur()
    const jeton = moi ? await jetonTiktok(moi) : null
    // Envoyée par Rubis : elle se complète, se publie ou se supprime ici. Reliée à la main : elle se gère dans TikTok.
    const parRubis = !!c.tiktok_envoyee_le
    const aCreer = parRubis ? adsAEnvoyerTiktok(c) : []
    const manquants = parRubis ? c.adsets.filter((s) => !s.tiktok_adgroup_id) : []
    const sansIdentite = parRubis && !c.tiktok_identite && (manquants.length > 0 || aCreer.length > 0)
    let lu = ''
    let refus = ''
    // Les lectures chez TikTok partent ensemble : la page attend la plus lente, pas leur somme.
    const [etatLu, identites] = await Promise.all([
      jeton && compte ? lireEtatSurTiktok(jeton, compte.id, c.tiktok_campagne_id, creesParRubis(c)).catch((e: unknown) => ((lu = e instanceof Error ? e.message : 'TikTok ne répond pas'), null)) : null,
      jeton && compte && sansIdentite ? listerIdentitesTiktok(jeton, compte.id, compte.bc_id).catch((e: unknown) => ((refus = e instanceof Error ? e.message : 'TikTok ne répond pas'), [])) : [],
    ])
    const etatTt: EtatSurTiktok | null = etatLu
    const verif = etatTt && parRubis ? verifierPublicationTiktok(etatTt) : null
    const diffuse = etatTt?.campagne.etat === 'ENABLE'
    const cartes = cartesIdentites(identites, ctx)
    return (
      <>
        {entete}
        {bandeau}
        <section className="pile">
          <div className="ligne entre">
            <h2>Sur TikTok, en ce moment</h2>
            <div className="ligne" style={{ gap: 16 }}>
              {compte && (
                <a href={lienAdsManagerTiktok(compte.id)} target="_blank" rel="noreferrer" className="lien fort">
                  Ouvrir dans TikTok Ads Manager
                </a>
              )}
              <Link href={`/clients/${client.id}/budgets/${budget.id}/editeur?campagne=${c.id}`} className="lien">
                Voir ses chiffres
              </Link>
            </div>
          </div>
          {compte ? (
            <p className="sous" style={{ margin: 0 }}>
              Compte pub :{' '}
              <a href={lienAdsManagerTiktok(compte.id)} target="_blank" rel="noreferrer" className="lien fort">
                {compte.nom}
              </a>{' '}
              ({compte.id}, {compte.devise})
            </p>
          ) : (
            <p className="sous" style={{ margin: 0 }}>
              Le compte pub de cette campagne n’est plus relié à un compte de TikTok lu par Rubis.
            </p>
          )}
          {!parRubis && (
            <p className="sous" style={{ margin: 0 }}>
              Créée dans TikTok et reliée au plan : elle se gère dans TikTok.
            </p>
          )}
          {!etatTt ? (
            <p className="sous">TikTok n’a pas pu être lu{lu ? ` : ${lu.replace(/\.\s*$/, '')}` : !jeton ? ' : TikTok n’est pas connecté' : ''}. Recharge la page.</p>
          ) : (
            <div className="tableau bloc">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Niveau</th>
                    <th scope="col">Nom</th>
                    <th scope="col">Sur TikTok</th>
                  </tr>
                </thead>
                <tbody>
                  {[{ niveau: 'Campagne', o: etatTt.campagne }, ...etatTt.adgroups.map((o) => ({ niveau: 'Ad set', o })), ...etatTt.ads.map((o) => ({ niveau: 'Pub', o }))].map(({ niveau, o }) => (
                    <tr key={`${niveau}:${o.id}`}>
                      <td>{niveau}</td>
                      <td style={{ overflowWrap: 'anywhere' }}>{o.nom}</td>
                      <td>
                        <Etat o={o} masculin={niveau === 'Ad set'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        {parRubis && etatTt && !c.tiktok_publiee_le && (
          <form action={supprimerBrouillonTiktok} className="pile">
            <input type="hidden" name="id" value={c.id} />
            {etatTt.campagne.nom !== c.nom && (
              <Message genre="erreur">
                Le plan a changé depuis l’envoi : sur TikTok, le brouillon s’appelle encore « {etatTt.campagne.nom} », le plan dit « {c.nom} ». Supprime ce brouillon pour renvoyer le plan tel qu’il est.
              </Message>
            )}
            <div className="ligne">
              <BoutonEnvoiMeta attente="Suppression sur TikTok…">Supprimer ce brouillon sur TikTok et repartir du plan</BoutonEnvoiMeta>
            </div>
            <p className="sous" style={{ margin: 0 }}>
              Seulement tant qu’il n’est pas publié. La campagne, ses ad sets et ses pubs passent « supprimés » chez TikTok ; rien n’a été dépensé.
            </p>
          </form>
        )}
        {manquants.length > 0 && (
          <form action={creerAdGroupsATiktok} className="pile">
            <input type="hidden" name="id" value={c.id} />
            <h2>Ad sets pas encore sur TikTok</h2>
            <p className="sous" style={{ margin: 0 }}>
              TikTok les a refusés à l’envoi ({manquants.map((s) => nomAdSet(c.nom, s.ordre)).join(', ')}). Corrige la cause, puis crée-les ici avec leurs pubs.
            </p>
            {sansIdentite && <ChoixIdentite cartes={cartes} client={client.nom} refus={refus} />}
            {bandeau && <ReponseIci>{bandeau}</ReponseIci>}
            <div className="ligne">
              <BoutonEnvoiMeta attente="Création sur TikTok…">Créer les ad sets et leurs pubs sur TikTok</BoutonEnvoiMeta>
            </div>
          </form>
        )}
        {manquants.length === 0 && aCreer.length > 0 && (
          <form action={creerPubsATiktok} className="pile">
            <input type="hidden" name="id" value={c.id} />
            <h2>Pubs pas encore sur TikTok</h2>
            <PubsDuPlan ads={aCreer} reglage={reglage} />
            {sansIdentite && <ChoixIdentite cartes={cartes} client={client.nom} refus={refus} />}
            <div className="ligne">
              <BoutonEnvoiMeta attente="Création sur TikTok…">Créer les pubs sur TikTok</BoutonEnvoiMeta>
            </div>
            <p className="sous">Elles sont créées en pause, avec le créatif de Drive et le texte de chaque ad.</p>
          </form>
        )}
        {verif && !diffuse && (
          <section className="pile">
            <h2>Publier</h2>
            {verif.bloquants.length ? (
              <>
                <p className="sous">Pas encore publiable :</p>
                <ul>
                  {verif.bloquants.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </>
            ) : (
              <form action={publierATiktok} className="pile">
                <input type="hidden" name="id" value={c.id} />
                <p className="sous">
                  En publiant, la diffusion commence et l’argent se dépense : {verif.ads.length} pub{verif.ads.length > 1 ? 's' : ''}, {verif.adgroups.length} ad set{verif.adgroups.length > 1 ? 's' : ''} et la campagne passent en diffusion, dans cet ordre.
                  Aucune date de fin : c’est toi qui l’arrêtes. Ton client {client.nom} la voit dans son espace à partir de là.
                </p>
                <div className="ligne">
                  <BoutonEnvoiMeta attente="Publication sur TikTok…">Publier sur TikTok</BoutonEnvoiMeta>
                  <Link href={retour.href} className={classeBouton('secondaire')}>
                    Annuler
                  </Link>
                </div>
              </form>
            )}
          </section>
        )}
        {diffuse && <p className="sous">La campagne est en diffusion sur TikTok{c.tiktok_publiee_le ? ` depuis le ${dateFr(c.tiktok_publiee_le.slice(0, 10))}` : ''}.</p>}
      </>
    )
  }
  if (!ctx.connecte || !compte) {
    return (
      <>
        {entete}
        {bandeau}
        <p className="sous">
          {!ctx.connecte
            ? 'TikTok n’est pas connecté.'
            : 'Le compte pub de cette campagne n’est relié à aucun compte de TikTok lu par Rubis. Coche le compte de TikTok et relie-le à ce compte pub.'}
        </p>
        <Link href="/mes-informations/tiktok" className={classeBouton('principal')}>
          Ouvrir Mes informations, TikTok
        </Link>
      </>
    )
  }

  const { id: moi } = await utilisateur()
  const jeton = moi ? await jetonTiktok(moi) : null
  let refus = ''
  // La préparation et les comptes TikTok se lisent ensemble.
  const [prep, identites] = await Promise.all([
    jeton ? preparerEnvoiTiktok(jeton, compte.id, c).catch(() => null) : null,
    jeton ? listerIdentitesTiktok(jeton, compte.id, compte.bc_id).catch((e: unknown) => ((refus = e instanceof Error ? e.message : 'TikTok ne répond pas'), [])) : [],
  ])
  const unite = compte.devise === 'USD' ? 'dollars' : `${uniteDevise(compte.devise)}s`
  const propose = budgetParJour(c.budget_usd, ctx.jours, ctx.valeur)
  const minimum = minimumJourTiktok(compte.devise, ctx.valeur)
  const cartes = cartesIdentites(identites, ctx)

  return (
    <>
      {entete}
      {bandeau}
      <section className="pile">
        <h2>Ce qui sera créé sur TikTok</h2>
        <div className="bloc" style={{ padding: 20 }}>
          <dl className="coordonnees">
            <div>
              <dt>Compte pub</dt>
              <dd>
                {compte.nom || compte.id} ({compte.devise})
              </dd>
            </div>
            <div>
              <dt>Campagne</dt>
              <dd>
                <NomCampagne nom={c.nom} />
              </dd>
            </div>
            <div>
              <dt>Objectif</dt>
              <dd>
                {c.objectif}
                {c.lieu && c.lieu !== 'Sur votre publicité' ? `, vers ${c.lieu}` : ''}
              </dd>
            </div>
            <div>
              <dt>État à la création</dt>
              <dd>En brouillon (en pause) : rien ne diffuse tant que tu ne publies pas.</dd>
            </div>
            <div>
              <dt>Date de fin, limite de diffusion</dt>
              <dd>
                {reglage?.frequence
                  ? `Aucune date de fin : c’est toi qui arrêtes la campagne. Fréquence : ${reglage.frequence.fois} fois tous les ${reglage.frequence.jours} jours au plus, TikTok l’exige pour la couverture.`
                  : 'Aucune. C’est toi qui arrêtes la campagne.'}
              </dd>
            </div>
            <div>
              <dt>Début</dt>
              <dd>{c.debut && c.debut > aujourdhui() ? `Le ${dateFr(c.debut)}` : 'Dès que tu publies'}</dd>
            </div>
          </dl>
        </div>
      </section>

      {!prep ? (
        <p className="sous">TikTok n’a pas pu être lu. Reconnecte TikTok, puis recommence.</p>
      ) : prep.bloquants.length ? (
        <section className="pile">
          <h2>Pas encore envoyable</h2>
          <ul>
            {prep.bloquants.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </section>
      ) : (
        <form action={envoyerATiktok} className="pile">
          <input type="hidden" name="id" value={c.id} />
          <section className="pile">
            <h2>Ad sets</h2>
            {prep.adsets.map((s) => (
              <div key={s.id} className="bloc pile" style={{ padding: 20 }}>
                <NomCampagne nom={s.nom} />
                <ul className="sous" style={{ margin: 0 }}>
                  {s.resume.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          <section className="pile">
            <h2>Pubs</h2>
            <PubsDuPlan ads={adsAEnvoyerTiktok(c)} reglage={prep.reglage} />
          </section>

          {prep.aCompleter.length > 0 && (
            <section className="pile">
              <h2>À compléter dans TikTok avant de publier</h2>
              <ul>
                {prep.aCompleter.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="pile">
            <h2>Réglages de l’objectif</h2>
            <div className="ligne" style={{ alignItems: 'start', flexWrap: 'wrap' }}>
              <div className="champ moyen">
                <label htmlFor="strategie">Stratégie d’enchère</label>
                <select id="strategie" name="strategie" className="choix" defaultValue="BID_TYPE_NO_BID">
                  {STRATEGIES_TIKTOK.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
                <span className="petit">{STRATEGIES_TIKTOK.map(([, l, d]) => `${l} : ${d}`).join(' ')}</span>
              </div>
              <div className="champ court">
                <label htmlFor="enchere_montant">
                  Coût par résultat cible ({unite} {uniteEnchereTiktok(prep.reglage)})
                </label>
                <input id="enchere_montant" name="enchere_montant" inputMode="decimal" placeholder="Si coût par résultat cible" />
              </div>
            </div>
          </section>

          <section className="pile">
            <h2>Réglages de l’envoi</h2>
            <div className="ligne" style={{ alignItems: 'start' }}>
              <ChoixIdentite cartes={cartes} client={client.nom} refus={refus} />
              <BudgetJourMeta
                id="budget_campagne"
                label={`Budget par jour de la campagne (${unite})`}
                defaut={propose ? String(propose).replace('.', ',') : ''}
                devise={compte.devise}
                unite={uniteDevise(compte.devise)}
                valeur={ctx.valeur}
                tauxMien={ctx.tauxMien}
                coutDollar={ctx.coutDollar}
                tauxBc={ctx.tauxBc}
                totalUsd={c.budget_usd}
                minimum={minimum}
                plateforme="TikTok"
              />
              <div className="champ moyen">
                <label htmlFor="categorie">Catégorie spéciale de pub</label>
                <select id="categorie" name="categorie" className="choix" defaultValue="">
                  <option value="">Aucune</option>
                  <option value="HOUSING">Immobilier</option>
                  <option value="EMPLOYMENT">Emploi</option>
                  <option value="CREDIT">Crédit</option>
                </select>
              </div>
            </div>
          </section>

          {bandeau && <ReponseIci>{bandeau}</ReponseIci>}
          <div className="ligne">
            <BoutonEnvoiMeta attente="Création sur TikTok…">Créer en brouillon sur TikTok</BoutonEnvoiMeta>
            <Link href={retour.href} className={classeBouton('secondaire')}>
              Annuler
            </Link>
          </div>
          <p className="sous">Les pubs sont créées en pause avec le créatif de Drive et le texte de chaque ad. Un ad pas prêt se crée plus tard, depuis cette page. Rubis relie la campagne à ce bon de commande dès sa création.</p>
        </form>
      )}
    </>
  )
}
