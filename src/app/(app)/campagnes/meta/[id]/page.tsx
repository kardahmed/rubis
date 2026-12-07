import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Chiffres, Diffusion, EnTetesChiffres } from '@/components/meta-campagnes'
import { Entete, Message, Tuiles, classeBouton, type Chiffre } from '@/components/ui'
import { aujourdhui } from '@/lib/calculs'
import { lireCampagneMeta } from '@/lib/donnees-campagnes-meta'
import { nombre } from '@/lib/format'
import { coutParResultat, enDollarsSiPossible, finPassee, objectifMeta, resultatMeta } from '@/lib/meta-libelles'
import { delierCampagneMeta, relierCampagneMeta } from '../actions'

export const metadata: Metadata = { title: 'Campagne sur Meta' }

const MESSAGES: Record<string, { genre: 'ok' | 'erreur'; texte: string }> = {
  relie: { genre: 'ok', texte: 'La campagne est reliée à son bon de commande.' },
  delie: { genre: 'ok', texte: 'La campagne n’est plus reliée.' },
  choisir: { genre: 'erreur', texte: 'Choisis d’abord la campagne du bon de commande.' },
  erreur: { genre: 'erreur', texte: 'Ça n’a pas abouti. Réessaie.' },
}

// Une campagne lue chez Meta : ses chiffres, ses ad sets, ses pubs, et la campagne du bon de commande qui lui correspond.
export default async function CampagneSurMeta({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ etat?: string | string[] }> }) {
  const [{ id }, { etat }] = await Promise.all([params, searchParams])
  const lue = /^\d{1,32}$/.test(id) ? await lireCampagneMeta(id) : null
  if (!lue) notFound()
  const { campagne: c, adsets, ads, aRelier } = lue
  const message = typeof etat === 'string' ? MESSAGES[etat] : undefined
  const { devise } = c.compte
  const t = c.totaux
  const depense = t ? enDollarsSiPossible(t.depense, devise, t.dollars) : null
  const cout = t ? coutParResultat(t.depense, t.dollars, t.resultats, t.resultat_type, devise) : null
  const nomAdSet = new Map(adsets.map((s) => [s.id, s.nom]))
  const finAdSet = new Map(adsets.map((s) => [s.id, s.fin]))
  // La date du jour se lit après les données : la page dépend de la personne connectée.
  const jour = aujourdhui()

  const chiffres: Chiffre[] = t
    ? [
        { label: 'Résultats', valeur: t.resultats === null ? '—' : nombre(t.resultats), note: t.resultats === null ? 'Meta n’en compte pas pour cette campagne' : resultatMeta(t.resultat_type) },
        { label: 'Couverture', valeur: t.couverture ? nombre(t.couverture) : '—', note: `${nombre(t.impressions)} impressions` },
        { label: 'Dépensé', valeur: depense?.dit ?? '—', note: depense?.dessous || undefined },
        { label: 'Coût par résultat', valeur: cout?.dit ?? '—', note: cout?.dessous || undefined },
      ]
    : []

  return (
    <>
      <Entete
        titre={c.nom || 'Campagne sans nom'}
        etiquette={<Diffusion etat={c.etat} finie={finPassee(c.fin, jour)} muette={!c.diffuse} />}
        sous={[objectifMeta(c.objectif), `compte ${c.compte.nom || c.compte.id}`, `campagne ${c.id}`].filter(Boolean).join(' · ')}
        retour={{ href: '/campagnes#meta', label: 'Toutes les campagnes' }}
      />
      {message && <Message genre={message.genre}>{message.texte}</Message>}
      {t ? <Tuiles chiffres={chiffres} /> : <p className="sous">Meta n’a encore rendu aucun chiffre pour cette campagne.</p>}
      {devise !== 'USD' && t && t.depense > 0 && (
        <p className="sous">
          {t.dollars === null
            ? 'Les taux du jour de cette devise ne sont pas encore tous chargés : le dépensé reste dans sa devise. Rubis les charge tout seul, à chaque lecture.'
            : 'Le dépensé est converti en dollars jour par jour, au taux du marché de chaque jour : un jour passé ne bouge plus.'}
        </p>
      )}

      <section className="pile">
        <h2>Bon de commande</h2>
        {c.plan ? (
          <div className="ligne entre">
            <div className="deux-lignes">
              <Link href={`/clients/${c.plan.client_id}/budgets/${c.plan.budget_id}`} className="fort" style={{ color: 'inherit' }}>
                {c.plan.client_nom}, {c.plan.budget_nom}
              </Link>
              <span className="sous petit">{c.plan.nom}</span>
            </div>
            <form action={delierCampagneMeta}>
              <input type="hidden" name="meta" value={c.id} />
              <button type="submit" className={classeBouton('secondaire')}>
                Délier
              </button>
            </form>
          </div>
        ) : aRelier.length === 0 ? (
          <p className="sous">Pas reliée. Aucune campagne Meta d’un bon de commande n’attend d’être reliée : elles se créent dans le plan média d’un bon de commande, depuis la fiche d’un client.</p>
        ) : (
          <>
            <p className="sous">Pas reliée. Relie-la à la campagne du bon de commande qui lui correspond : Rubis saura ce qui était prévu pour elle.</p>
            <form action={relierCampagneMeta} className="ligne" style={{ alignItems: 'end' }}>
              <input type="hidden" name="meta" value={c.id} />
              <div className="champ moyen">
                <label htmlFor="campagne">Campagne du bon de commande</label>
                <select id="campagne" name="campagne" className="choix" defaultValue="">
                  <option value="">Choisir</option>
                  {aRelier.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.client_nom}, {p.budget_nom} : {p.nom}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" className={classeBouton('principal')}>
                Relier
              </button>
            </form>
          </>
        )}
      </section>

      <section className="pile">
        <div className="ligne entre">
          <h2>Ad sets</h2>
          <span className="sous">{adsets.length}</span>
        </div>
        {adsets.length === 0 ? (
          <p className="sous">Aucun ad set lu pour cette campagne.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 1100 }}>
              <thead>
                <tr>
                  <th scope="col">Ad set</th>
                  <th scope="col">Diffusion</th>
                  <EnTetesChiffres />
                </tr>
              </thead>
              <tbody>
                {adsets.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="deux-lignes">
                        <span className="fort">{s.nom || 'Sans nom'}</span>
                        <span className="sous petit">{s.id}</span>
                      </div>
                    </td>
                    <td>
                      <Diffusion etat={s.etat} masculin finie={finPassee(s.fin, jour)} />
                    </td>
                    <Chiffres totaux={s.totaux} devise={devise} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="pile">
        <div className="ligne entre">
          <h2>Pubs</h2>
          <span className="sous">{ads.length}</span>
        </div>
        {ads.length === 0 ? (
          <p className="sous">Aucune pub lue pour cette campagne.</p>
        ) : (
          <div className="tableau bloc">
            <table style={{ minWidth: 1100 }}>
              <thead>
                <tr>
                  <th scope="col">Pub</th>
                  <th scope="col">Diffusion</th>
                  <EnTetesChiffres />
                </tr>
              </thead>
              <tbody>
                {ads.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div className="deux-lignes">
                        <span className="fort">{a.nom || 'Sans nom'}</span>
                        <span className="sous petit">{nomAdSet.get(a.adset_id) || a.adset_id}</span>
                      </div>
                    </td>
                    <td>
                      <Diffusion etat={a.etat} finie={finPassee(finAdSet.get(a.adset_id) ?? null, jour)} />
                    </td>
                    <Chiffres totaux={a.totaux} devise={devise} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
