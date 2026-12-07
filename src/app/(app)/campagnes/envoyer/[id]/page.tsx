import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Diffusion } from '@/components/meta-campagnes'
import { NomCampagne } from '@/components/plan'
import { Entete, Message, classeBouton } from '@/components/ui'
import { nomBudget } from '@/lib/budgets'
import { aujourdhui, dateFr } from '@/lib/calculs'
import { estIdentifiant } from '@/lib/donnees'
import { adsAEnvoyer, budgetParJour, lireContexteEnvoi } from '@/lib/donnees-envoi'
import { jetonMeta } from '@/lib/donnees-meta'
import { usd } from '@/lib/format'
import { lireEtatSurMeta, manqueAd, preparerEnvoi, verifierPublication, type EtatSurMeta } from '@/lib/meta-envoi'
import { montantDevise, uniteDevise } from '@/lib/meta-libelles'
import { utilisateur } from '@/lib/supabase/server'
import { creerPubsAMeta, envoyerAMeta, publierAMeta } from '../actions'

export const metadata: Metadata = { title: 'Envoyer à Meta' }

const MESSAGES: Record<string, { genre: 'ok' | 'erreur'; texte: string }> = {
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

function ChoixPage({ pages }: { pages: { id: string; nom: string }[] }) {
  return (
    <div className="champ moyen">
      <label htmlFor="page">Page Facebook de la pub</label>
      <select id="page" name="page" className="choix" required defaultValue="">
        <option value="" disabled>
          Choisir
        </option>
        {pages.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nom}
          </option>
        ))}
      </select>
    </div>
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
            const manque = manqueAd({ ...x, adsetMeta: x.adsetMeta ?? 'a-creer' }, destination)
            return (
              <tr key={x.id}>
                <td style={{ overflowWrap: 'anywhere' }}>{x.nom}</td>
                <td className="sous" style={{ whiteSpace: 'pre-line', maxWidth: 360 }}>
                  {x.texte ? (x.texte.length > 140 ? `${x.texte.slice(0, 140)}…` : x.texte) : '—'}
                  {x.titre ? `\nTitre : ${x.titre}` : ''}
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

// La confirmation avant d'envoyer une campagne du plan à Meta : tout ce qui sera créé, en brouillon, et ce qui restera à compléter.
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
      {message ? ` Réponse de Meta : ${message}` : ''}
    </Message>
  )

  if (c.meta_campagne_id) {
    const { id: moi } = await utilisateur()
    const jeton = moi ? await jetonMeta(moi) : null
    let etatMeta: EtatSurMeta | null = null
    let lu = ''
    try {
      if (jeton) etatMeta = await lireEtatSurMeta(jeton, c.meta_campagne_id)
    } catch (e) {
      lu = e instanceof Error ? e.message : 'Meta ne répond pas'
    }
    const verif = etatMeta ? verifierPublication(etatMeta) : null
    const aCreer = adsAEnvoyer(c)
    const destination = jeton && aCreer.length ? (await preparerEnvoi(jeton, c, ctx.audiences)).reglage?.destination : undefined
    const diffuse = etatMeta?.campagne.status === 'ACTIVE'
    return (
      <>
        {entete}
        {bandeau}
        <section className="pile">
          <div className="ligne entre">
            <h2>Sur Meta, en ce moment</h2>
            <Link href={`/campagnes/meta/${c.meta_campagne_id}`} className="lien">
              Voir ses chiffres
            </Link>
          </div>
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
                      <td>{o.name}</td>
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
        {aCreer.length > 0 && (
          <form action={creerPubsAMeta} className="pile">
            <input type="hidden" name="id" value={c.id} />
            <h2>Pubs pas encore sur Meta</h2>
            <PubsDuPlan ads={aCreer} destination={destination} />
            {!c.meta_page_id && <ChoixPage pages={ctx.pages} />}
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
  const prep = jeton ? await preparerEnvoi(jeton, c, ctx.audiences) : null
  const unite = compte.devise === 'USD' ? 'dollars' : `${uniteDevise(compte.devise)}s`
  const proposeCampagne = budgetParJour(c.budget_usd, ctx.jours, ctx.valeur)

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
                    <div className="champ court">
                      <label htmlFor={`budget_${s.id}`}>Budget par jour ({unite})</label>
                      <input id={`budget_${s.id}`} name={`budget_${s.id}`} inputMode="decimal" required defaultValue={propose ? String(propose).replace('.', ',') : ''} />
                      {plan?.budget_usd ? <span className="petit sous">Prévu : {usd(plan.budget_usd)} au total</span> : null}
                    </div>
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

          <section className="pile">
            <h2>Réglages de l’envoi</h2>
            <div className="ligne" style={{ alignItems: 'end' }}>
              {c.mode === 'cbo' && (
                <div className="champ court">
                  <label htmlFor="budget_campagne">Budget par jour de la campagne ({unite})</label>
                  <input id="budget_campagne" name="budget_campagne" inputMode="decimal" required defaultValue={proposeCampagne ? String(proposeCampagne).replace('.', ',') : ''} />
                  <span className="petit sous">
                    Prévu : {usd(c.budget_usd)} au total
                    {ctx.jours ? ` sur ${ctx.jours} jours` : ', sans date de fin prévue'}
                    {proposeCampagne && compte.devise !== 'USD' ? `, soit ${montantDevise(proposeCampagne, compte.devise)} par jour` : ''}
                  </span>
                </div>
              )}
              <ChoixPage pages={ctx.pages} />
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

          <div className="ligne">
            <button type="submit" className={classeBouton('principal')}>
              Créer en brouillon sur Meta
            </button>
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
