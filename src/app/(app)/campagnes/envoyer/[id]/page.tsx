import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Diffusion } from '@/components/meta-campagnes'
import { NomCampagne } from '@/components/plan'
import { Entete, Message, classeBouton } from '@/components/ui'
import { nomBudget } from '@/lib/budgets'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { estIdentifiant } from '@/lib/donnees'
import { adsAEnvoyer, budgetParJour, lireContexteEnvoi, type PageEnvoi } from '@/lib/donnees-envoi'
import { nomAdSet } from '@/lib/ads'
import { BudgetJourMeta } from '@/components/BudgetJourMeta'
import { BoutonEnvoiMeta, ReponseIci } from '@/components/EnvoiMeta'
import { PhotoPage } from '@/components/PhotoPage'
import { jetonMeta } from '@/lib/donnees-meta'
import { minimumJourMeta } from '@/lib/meta-api'
import { lireEtatSurMeta, manqueAd, preparerEnvoi, verifierPublication, type EtatSurMeta } from '@/lib/meta-envoi'
import { uniteDevise } from '@/lib/meta-libelles'
import { utilisateur } from '@/lib/supabase/server'
import { ReglagesObjet } from '@/components/ReglagesObjet'
import { lirePixelsMeta } from '@/lib/meta-audiences'
import { formulairesDeLaPage } from '@/lib/meta-medias'
import { creerAdSetsAMeta, creerPubsAMeta, supprimerBrouillonMeta, envoyerAMeta, publierAMeta } from '../actions'

export const metadata: Metadata = { title: 'Envoyer à Meta' }

const MESSAGES: Record<string, { genre: 'ok' | 'erreur'; texte: string }> = {
  objet: { genre: 'erreur', texte: 'Il manque un réglage de l’objectif, rien n’a été envoyé.' },
  brouillon_supprime: { genre: 'ok', texte: 'Le brouillon est supprimé sur Meta. La campagne repart du plan tel qu’il est : vérifie-la, puis renvoie-la.' },
  envoye: { genre: 'ok', texte: 'La campagne, ses ad sets et ses pubs sont créés sur Meta, en brouillon. Rien ne diffuse : vérifie-les dans Meta, puis publie.' },
  pubs_ok: { genre: 'ok', texte: 'Les pubs sont créées sur Meta, en brouillon. Rien ne diffuse tant que tu ne publies pas.' },
  pubs: { genre: 'erreur', texte: 'Une partie des pubs n’a pas été créée sur Meta. Corrige l’ad, puis reclique « Créer les pubs sur Meta ».' },
  publiee: { genre: 'ok', texte: 'La campagne est publiée sur Meta : elle diffuse, et ton client la voit dans son espace.' },
  publication: { genre: 'erreur', texte: 'Meta a refusé une partie de la publication. La campagne reste éteinte.' },
  partiel: { genre: 'erreur', texte: 'La campagne est créée sur Meta en brouillon, mais Meta a refusé un ad set. Complète-le dans Meta.' },
  refus: { genre: 'erreur', texte: 'Meta a refusé la création. Rien n’a été créé.' },
  deja: { genre: 'erreur', texte: 'Cette campagne est déjà envoyée à Meta.' },
  compte: { genre: 'erreur', texte: 'Le compte pub de cette campagne n’est relié à aucun compte de Meta lu par Rubis.' },
  reconnecter: { genre: 'erreur', texte: 'Meta a fermé la connexion. Reconnecte Meta, puis recommence.' },
  bloque: { genre: 'erreur', texte: 'Cette campagne ne peut pas encore être envoyée. La raison est juste en dessous.' },
  page: { genre: 'erreur', texte: 'Choisis la page Facebook de la pub.' },
  budget: { genre: 'erreur', texte: 'Écris un budget par jour plus grand que zéro.' },
  erreur: { genre: 'erreur', texte: 'Ça n’a pas abouti. Réessaie.' },
}

// La page Facebook de la pub : seulement celles rattachées au client, avec leur photo et leur compte Instagram.
// Aucune encore : les pages sans client se proposent, et celle choisie se rattache à ce client à l'envoi.
const CartesPages = ({ pages }: { pages: PageEnvoi[] }) => (
  <div className="choix-pages">
    {pages.map((p, i) => (
      <label key={p.id} className="choix-page">
        <input type="radio" name="page" value={p.id} required defaultChecked={pages.length === 1 && i === 0} />
        <PhotoPage photo={p.photo} nom={p.nom} taille={40} />
        <span className="deux-lignes">
          <span className="fort">{p.nom}</span>
          <span className="petit sous">{p.instagram ? `Instagram relié${/^\d+$/.test(p.instagram) ? '' : ` : @${p.instagram}`}` : 'Instagram pas relié'}</span>
        </span>
      </label>
    ))}
  </div>
)

function ChoixPage({ pages, libres, client }: { pages: PageEnvoi[]; libres: PageEnvoi[]; client: string }) {
  return (
    <fieldset className="champ" style={{ flexBasis: '100%', border: 0, padding: 0, margin: 0, gap: 10 }}>
      <legend className="etiquette-champ">Page Facebook de la pub ({client})</legend>
      {pages.length > 0 ? (
        <CartesPages pages={pages} />
      ) : libres.length > 0 ? (
        <>
          <span className="petit sous">Aucune page n’est encore rattachée à {client}. Choisis-la parmi tes pages sans client : elle lui sera rattachée à l’envoi.</span>
          <CartesPages pages={libres} />
        </>
      ) : (
        <span className="petit sous">
          Aucune page libre. Rattache la page de {client} dans{' '}
          <Link href="/mes-informations/meta" className="lien fort">
            Mes informations, Meta
          </Link>
          .
        </span>
      )}
    </fieldset>
  )
}

// Les ads du plan qui deviendront des pubs, et ce qui manque à ceux qui ne sont pas prêts.
function PubsDuPlan({ ads, destination }: { ads: ReturnType<typeof adsAEnvoyer>; destination: string | undefined }) {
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
            const manque = manqueAd({ ...x, adsetMeta: x.adsetMeta ?? 'a-creer' }, destination, { formulaire: 'a-choisir', magasin: 'a-choisir' })
            return (
              <tr key={x.id}>
                <td style={{ overflowWrap: 'anywhere' }}>{x.nom}</td>
                <td className="sous" style={{ whiteSpace: 'pre-line', maxWidth: 360 }}>
                  {x.texte ? (x.texte.length > 140 ? `${x.texte.slice(0, 140)}…` : x.texte) : '—'}
                  {x.titre ? `\nTitre : ${x.titre}` : ''}
                </td>
                <td>{manque ?? (x.meta_media ? 'Oui. Le créatif vient de Meta.' : 'Oui. Le créatif est lu dans Drive à l’envoi.')}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// La confirmation avant d'envoyer une campagne du plan à Meta : tout ce qui sera créé, en brouillon, et ce qui restera à compléter.
// Le gestionnaire de pubs de Meta, ouvert sur le compte, et sur la campagne, l'ad set ou la pub demandés.
function lienGestionnaire(compte: string, niveau: 'campaigns' | 'adsets' | 'ads', id?: string) {
  const p = new URLSearchParams({ act: compte })
  if (id) p.set(niveau === 'campaigns' ? 'selected_campaign_ids' : niveau === 'adsets' ? 'selected_adset_ids' : 'selected_ad_ids', id)
  return `https://adsmanager.facebook.com/adsmanager/manage/${niveau}?${p.toString()}`
}

export default async function EnvoyerAMeta({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ etat?: string; message?: string }> }) {
  const [{ id }, { etat, message }] = await Promise.all([params, searchParams])
  if (!estIdentifiant(id)) notFound()
  const ctx = await lireContexteEnvoi(id)
  if (!ctx || ctx.campagne.plateforme !== 'Meta') notFound()
  const { campagne: c, compte, client, budget } = ctx
  const info = etat ? MESSAGES[etat] : undefined
  const retour = { href: `/clients/${client.id}/budgets/${budget.id}`, label: `${client.nom}, ${nomBudget(budget as Parameters<typeof nomBudget>[0])}` }

  const entete = <Entete titre="Envoyer à Meta" sous={<NomCampagne nom={c.nom} />} retour={retour} />
  const bandeau = info && (
    <Message genre={info.genre}>
      {info.texte}
      {message ? (etat === 'objet' ? ` ${message}` : ` Réponse de Meta : ${message}`) : ''}
    </Message>
  )

  if (c.meta_campagne_id) {
    const { id: moi } = await utilisateur()
    const jeton = moi ? await jetonMeta(moi) : null
    let etatMeta: EtatSurMeta | null = null
    let lu = ''
    const aCreer = adsAEnvoyer(c)
    // Les ad sets du plan que Meta a refusés à l'envoi : ils se créent ici, avec leurs pubs.
    const manquants = c.adsets.filter((s) => !s.meta_adset_id)
    // Les lectures chez Meta partent ensemble : la page attend la plus lente, pas leur somme.
    const [etatLu, prepLu, minimumAdSets] = await Promise.all([
      jeton ? lireEtatSurMeta(jeton, c.meta_campagne_id).catch((e: unknown) => (lu = e instanceof Error ? e.message : 'Meta ne répond pas', null)) : null,
      jeton && aCreer.length ? preparerEnvoi(jeton, c, ctx.audiences) : null,
      jeton && compte && manquants.length ? minimumJourMeta(jeton, compte.id) : null,
    ])
    etatMeta = etatLu
    const verif = etatMeta ? verifierPublication(etatMeta) : null
    const destination = prepLu?.reglage?.destination
    const diffuse = etatMeta?.campagne.status === 'ACTIVE'
    return (
      <>
        {entete}
        {bandeau}
        <section className="pile">
          <div className="ligne entre">
            <h2>Sur Meta, en ce moment</h2>
            <div className="ligne" style={{ gap: 16 }}>
              <a href={lienGestionnaire(compte?.id ?? '', 'campaigns', c.meta_campagne_id)} target="_blank" rel="noreferrer" className="lien fort">
                Ouvrir dans le gestionnaire de pubs
              </a>
              <Link href={`/campagnes/meta/${c.meta_campagne_id}`} className="lien">
                Voir ses chiffres
              </Link>
            </div>
          </div>
          {compte && (
            <p className="sous" style={{ margin: 0 }}>
              Compte pub :{' '}
              <a href={lienGestionnaire(compte.id, 'campaigns')} target="_blank" rel="noreferrer" className="lien fort">
                {compte.nom}
              </a>{' '}
              (act_{compte.id}, {compte.devise})
            </p>
          )}
          {!etatMeta ? (
            <p className="sous">Meta n’a pas pu être lu{lu ? ` : ${lu}` : ''}. Recharge la page.</p>
          ) : (
            <div className="tableau bloc">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Niveau</th>
                    <th scope="col">Nom</th>
                    <th scope="col">Sur Meta</th>
                  </tr>
                </thead>
                <tbody>
                  {[{ niveau: 'Campagne', o: etatMeta.campagne }, ...etatMeta.adsets.map((o) => ({ niveau: 'Ad set', o })), ...etatMeta.ads.map((o) => ({ niveau: 'Pub', o }))].map(({ niveau, o }) => (
                    <tr key={o.id}>
                      <td>{niveau}</td>
                      <td>
                        <a href={lienGestionnaire(compte?.id ?? '', niveau === 'Campagne' ? 'campaigns' : niveau === 'Ad set' ? 'adsets' : 'ads', o.id)} target="_blank" rel="noreferrer" className="lien">
                          {o.name}
                        </a>
                      </td>
                      <td>
                        <Diffusion etat={o.effective_status} masculin={niveau === 'Ad set'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        {etatMeta && !c.meta_publiee_le && (
          <form action={supprimerBrouillonMeta} className="pile">
            <input type="hidden" name="id" value={c.id} />
            {etatMeta.campagne.name !== c.nom && (
              <Message genre="erreur">
                Le plan a changé depuis l’envoi : sur Meta, le brouillon s’appelle encore « {etatMeta.campagne.name} », le plan dit « {c.nom} ». Supprime ce brouillon pour renvoyer le plan tel qu’il est.
              </Message>
            )}
            <div className="ligne">
              <BoutonEnvoiMeta attente="Suppression sur Meta…">Supprimer ce brouillon sur Meta et repartir du plan</BoutonEnvoiMeta>
            </div>
            <p className="sous" style={{ margin: 0 }}>
              Seulement tant qu’il n’est pas publié. La campagne, ses ad sets et ses pubs passent « supprimés » chez Meta ; rien n’a été dépensé.
            </p>
          </form>
        )}
        {manquants.length > 0 && (
          <form action={creerAdSetsAMeta} className="pile">
            <input type="hidden" name="id" value={c.id} />
            <h2>Ad sets pas encore sur Meta</h2>
            <p className="sous" style={{ margin: 0 }}>
              Meta les a refusés à l’envoi ({manquants.map((s) => nomAdSet(c.nom, s.ordre)).join(', ')}). Corrige la cause (par exemple une page reliée à WhatsApp), puis crée-les ici avec leurs pubs.
            </p>
            <ChoixPage pages={ctx.pages} libres={ctx.pagesLibres} client={ctx.client.nom} />
            {c.mode === 'abo' &&
              manquants.map((s) => {
                const propose = budgetParJour(s.budget_usd ?? null, ctx.jours, ctx.valeur)
                return compte ? <BudgetJourMeta key={s.id} id={`budget_${s.id}`} label={`Budget par jour, ${nomAdSet(c.nom, s.ordre)} (${uniteDevise(compte.devise)})`} defaut={propose ? String(propose).replace('.', ',') : ''} devise={compte.devise} unite={uniteDevise(compte.devise)} valeur={ctx.valeur} tauxMien={ctx.tauxMien} coutDollar={ctx.coutDollar} tauxBc={ctx.tauxBc} totalUsd={s.budget_usd ?? null} minimum={minimumAdSets} /> : null
              })}
            {bandeau && <ReponseIci>{bandeau}</ReponseIci>}
            <div className="ligne">
              <BoutonEnvoiMeta attente="Création sur Meta…">Créer les ad sets et leurs pubs sur Meta</BoutonEnvoiMeta>
            </div>
          </form>
        )}
        {manquants.length === 0 && aCreer.length > 0 && (
          <form action={creerPubsAMeta} className="pile">
            <input type="hidden" name="id" value={c.id} />
            <h2>Pubs pas encore sur Meta</h2>
            <PubsDuPlan ads={aCreer} destination={destination} />
            {!c.meta_page_id && <ChoixPage pages={ctx.pages} libres={ctx.pagesLibres} client={ctx.client.nom} />}
            <div className="ligne">
              <button type="submit" className={classeBouton('principal')}>
                Créer les pubs sur Meta
              </button>
            </div>
            <p className="sous">Elles sont créées en pause, avec le créatif de Drive, le texte et le titre de chaque ad.</p>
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
              <form action={publierAMeta} className="pile">
                <input type="hidden" name="id" value={c.id} />
                <p className="sous">
                  En publiant, la diffusion commence et l’argent se dépense : {verif.ads.length} pub{verif.ads.length > 1 ? 's' : ''}, {verif.adsets.length} ad set{verif.adsets.length > 1 ? 's' : ''} et la campagne passent en diffusion, dans cet ordre.
                  Aucune date de fin : c’est toi qui l’arrêtes. Ton client {client.nom} la voit dans son espace à partir de là.
                </p>
                <div className="ligne">
                  <button type="submit" className={classeBouton('principal')}>
                    Publier sur Meta
                  </button>
                  <Link href={retour.href} className={classeBouton('secondaire')}>
                    Annuler
                  </Link>
                </div>
              </form>
            )}
          </section>
        )}
        {diffuse && <p className="sous">La campagne est en diffusion sur Meta{c.meta_publiee_le ? ` depuis le ${dateFr(c.meta_publiee_le.slice(0, 10))}` : ''}.</p>}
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
            ? 'Meta n’est pas connecté.'
            : 'Le compte pub de cette campagne n’est relié à aucun compte de Meta lu par Rubis. Coche le compte de Meta et relie-le à ce compte pub.'}
        </p>
        <Link href="/mes-informations/meta" className={classeBouton('principal')}>
          Ouvrir Mes informations, Meta
        </Link>
      </>
    )
  }

  const { id: moi } = await utilisateur()
  const jeton = moi ? await jetonMeta(moi) : null
  // Préparation et minimum de Meta lus ensemble.
  const [prep, minimumJour] = await Promise.all([jeton ? preparerEnvoi(jeton, c, ctx.audiences) : null, jeton && compte ? minimumJourMeta(jeton, compte.id) : null])
  const unite = compte.devise === 'USD' ? 'dollars' : `${uniteDevise(compte.devise)}s`
  const proposeCampagne = budgetParJour(c.budget_usd, ctx.jours, ctx.valeur)
  // Ce que l'objectif demande en plus : les pixels du compte, les formulaires des pages du client.
  const besoin = prep?.reglage?.besoin
  const [pixels, formulaires] = await Promise.all([
    jeton && (besoin === 'pixel' || c.objectif.startsWith('Ventes')) ? lirePixelsMeta(jeton, compte.id).catch(() => []) : [],
    jeton && besoin === 'formulaire'
      ? Promise.all(ctx.pages.map((p) => formulairesDeLaPage(jeton, p.id).then((fs) => fs.map((f) => ({ ...f, page: p.nom }))).catch(() => []))).then((x) => x.flat())
      : [],
  ])
  // minimumJour : le budget par jour minimum du compte chez Meta, dans sa devise, vérifié avant l'envoi.

  return (
    <>
      {entete}
      {bandeau}
      <section className="pile">
        <h2>Ce qui sera créé sur Meta</h2>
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
                {c.lieu ? `, vers ${c.lieu}` : ''}
              </dd>
            </div>
            <div>
              <dt>État à la création</dt>
              <dd>En brouillon (en pause) : rien ne diffuse tant que tu ne publies pas.</dd>
            </div>
            <div>
              <dt>Date de fin, limite de diffusion</dt>
              <dd>Aucune. C’est toi qui arrêtes la campagne.</dd>
            </div>
            <div>
              <dt>Début</dt>
              <dd>{c.debut && c.debut > aujourdhui() ? `Le ${dateFr(c.debut)}` : 'Dès que tu publies'}</dd>
            </div>
          </dl>
        </div>
      </section>

      {!prep ? (
        <p className="sous">Meta n’a pas pu être lu. Reconnecte Meta, puis recommence.</p>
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
        <form action={envoyerAMeta} className="pile">
          <input type="hidden" name="id" value={c.id} />
          <section className="pile">
            <h2>Ad sets</h2>
            {prep.adsets.map((s) => {
              const plan = c.adsets.find((a) => a.id === s.id)
              const propose = budgetParJour(plan?.budget_usd ?? null, ctx.jours, ctx.valeur)
              return (
                <div key={s.id} className="bloc pile" style={{ padding: 20 }}>
                  <NomCampagne nom={s.nom} />
                  <ul className="sous" style={{ margin: 0 }}>
                    {s.resume.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                  {c.mode === 'abo' && (
                    <BudgetJourMeta id={`budget_${s.id}`} label={`Budget par jour (${unite})`} defaut={propose ? String(propose).replace('.', ',') : ''} devise={compte.devise} unite={uniteDevise(compte.devise)} valeur={ctx.valeur} tauxMien={ctx.tauxMien} coutDollar={ctx.coutDollar} tauxBc={ctx.tauxBc} totalUsd={plan?.budget_usd ?? null} minimum={minimumJour} />
                  )}
                </div>
              )
            })}
          </section>

          <section className="pile">
            <h2>Pubs</h2>
            <PubsDuPlan ads={adsAEnvoyer(c)} destination={prep.reglage?.destination} />
          </section>

          {prep.aCompleter.length > 0 && (
            <section className="pile">
              <h2>À compléter dans Meta avant de publier</h2>
              <ul>
                {prep.aCompleter.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </section>
          )}

          <ReglagesObjet reglage={prep.reglage} objectif={c.objectif} pixels={pixels} formulaires={formulaires} unite={unite} />

          <section className="pile">
            <h2>Réglages de l’envoi</h2>
            <div className="ligne" style={{ alignItems: 'start' }}>
              <ChoixPage pages={ctx.pages} libres={ctx.pagesLibres} client={ctx.client.nom} />
              {c.mode === 'cbo' && (
                <BudgetJourMeta id="budget_campagne" label={`Budget par jour de la campagne (${unite})`} defaut={proposeCampagne ? String(proposeCampagne).replace('.', ',') : ''} devise={compte.devise} unite={uniteDevise(compte.devise)} valeur={ctx.valeur} tauxMien={ctx.tauxMien} coutDollar={ctx.coutDollar} tauxBc={ctx.tauxBc} totalUsd={c.budget_usd} minimum={minimumJour} />
              )}
              <div className="champ moyen">
                <label htmlFor="categorie">Catégorie spéciale de pub</label>
                <select id="categorie" name="categorie" className="choix" defaultValue="">
                  <option value="">Aucune</option>
                  <option value="HOUSING">Immobilier</option>
                  <option value="EMPLOYMENT">Emploi</option>
                  <option value="CREDIT">Crédit</option>
                  <option value="ISSUES_ELECTIONS_POLITICS">Politique ou enjeux de société</option>
                </select>
              </div>
            </div>
          </section>

          {bandeau && <ReponseIci>{bandeau}</ReponseIci>}
          <div className="ligne">
            <BoutonEnvoiMeta attente="Création sur Meta…">Créer en brouillon sur Meta</BoutonEnvoiMeta>
            <Link href={retour.href} className={classeBouton('secondaire')}>
              Annuler
            </Link>
          </div>
          <p className="sous">Les pubs sont créées en pause avec le créatif de Drive, le texte et le titre de chaque ad. Un ad pas prêt se crée plus tard, depuis cette page. Rubis relie la campagne à ce bon de commande dès sa création.</p>
        </form>
      )}
    </>
  )
}
