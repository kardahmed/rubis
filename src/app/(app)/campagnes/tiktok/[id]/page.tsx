import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EnTetesChiffres } from '@/components/meta-campagnes'
import { ChiffresTiktok, DiffusionTiktok } from '@/components/tiktok-campagnes'
import { Entete, Message, Tuiles, classeBouton, type Chiffre } from '@/components/ui'
import { lireCampagneTiktok } from '@/lib/donnees-campagnes-tiktok'
import { nombre } from '@/lib/format'
import { coutParResultat, enDollarsSiPossible } from '@/lib/meta-libelles'
import { objectifTiktok, resultatCampagneTiktok, typeCoutTiktok, type TotauxTiktok } from '@/lib/tiktok-libelles'
import { delierCampagneTiktok, relierCampagneTiktok } from '../actions'

export const metadata: Metadata = { title: 'Campagne sur TikTok' }

const MESSAGES: Record<string, { genre: 'ok' | 'erreur'; texte: string }> = {
  relie: { genre: 'ok', texte: 'La campagne est reliée à son bon de commande.' },
  delie: { genre: 'ok', texte: 'La campagne n’est plus reliée.' },
  choisir: { genre: 'erreur', texte: 'Choisis d’abord la campagne du bon de commande.' },
  erreur: { genre: 'erreur', texte: 'Ça n’a pas abouti. Réessaie.' },
}

// Le nom d'une pub TikTok est souvent son texte entier : il tient sur deux lignes.
const DEUX_LIGNES = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } as const

// Une campagne lue chez TikTok : ses chiffres, ses ad sets, ses pubs, et la campagne du bon de commande qui lui correspond.
// La même page que « Campagne sur Meta » (maquette validée le 23/12/2026).
export default async function CampagneSurTiktok({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ etat?: string | string[] }> }) {
  const [{ id }, { etat }] = await Promise.all([params, searchParams])
  const lue = /^\d{1,32}$/.test(id) ? await lireCampagneTiktok(id) : null
  if (!lue) notFound()
  const { campagne: c, adgroups, ads, aRelier } = lue
  const message = typeof etat === 'string' ? MESSAGES[etat] : undefined
  const { devise } = c.compte
  const t = c.totaux
  // Le résultat de chaque ligne suit le même objectif : celui du plan quand la campagne est reliée, sinon celui de TikTok.
  const resultat = (x: TotauxTiktok | null) => (x ? resultatCampagneTiktok(x, c.objectif, c.plan?.objectif ?? null) : null)
  const r = resultat(t)
  const depense = t ? enDollarsSiPossible(t.depense, devise, t.dollars) : null
  const cout = t && r ? coutParResultat(t.depense, t.dollars, r.valeur, typeCoutTiktok(r), devise) : null
  const nomAdGroup = new Map(adgroups.map((s) => [s.id, s.nom]))

  const chiffres: Chiffre[] = t
    ? [
        { label: 'Résultats', valeur: r ? nombre(r.valeur) : '—', note: r ? r.nom : 'TikTok n’en compte pas pour cette campagne' },
        { label: 'Couverture', valeur: t.couverture ? nombre(t.couverture) : '—', note: `${nombre(t.impressions)} impressions` },
        { label: 'Dépensé', valeur: depense?.dit ?? '—', note: depense?.dessous || undefined },
        { label: 'Coût par résultat', valeur: cout?.dit ?? '—', note: cout?.dessous || undefined },
      ]
    : []

  return (
    <>
      <Entete
        titre={c.nom || 'Campagne sans nom'}
        etiquette={<DiffusionTiktok o={c} />}
        sous={[objectifTiktok(c.objectif), `compte ${c.compte.nom || c.compte.id}`, `campagne ${c.id}`].filter(Boolean).join(' · ')}
        retour={{ href: '/campagnes', label: 'Toutes les campagnes' }}
      />
      {message && <Message genre={message.genre}>{message.texte}</Message>}
      {t ? <Tuiles chiffres={chiffres} /> : <p className="sous">TikTok n’a encore rendu aucun chiffre pour cette campagne.</p>}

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
            <form action={delierCampagneTiktok}>
              <input type="hidden" name="tiktok" value={c.id} />
              <button type="submit" className={classeBouton('secondaire')}>
                Délier
              </button>
            </form>
          </div>
        ) : aRelier.length === 0 ? (
          <p className="sous">Pas reliée. Aucune campagne TikTok d’un bon de commande n’attend d’être reliée : elles se créent dans le plan média d’un bon de commande, depuis la fiche d’un client.</p>
        ) : (
          <>
            <p className="sous">Pas reliée. Relie-la à la campagne du bon de commande qui lui correspond : Rubis saura ce qui était prévu pour elle.</p>
            <form action={relierCampagneTiktok} className="ligne" style={{ alignItems: 'end' }}>
              <input type="hidden" name="tiktok" value={c.id} />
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
          <span className="sous">{adgroups.length}</span>
        </div>
        {adgroups.length === 0 ? (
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
                {adgroups.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="deux-lignes">
                        <span className="fort">{s.nom || 'Sans nom'}</span>
                        <span className="sous petit">{s.id}</span>
                      </div>
                    </td>
                    <td>
                      <DiffusionTiktok o={s} masculin />
                    </td>
                    <ChiffresTiktok totaux={s.totaux} devise={devise} resultat={resultat(s.totaux)} />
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
                    <td style={{ maxWidth: 380 }}>
                      <div className="deux-lignes">
                        <span className="fort" style={DEUX_LIGNES} title={a.nom || undefined}>
                          {a.nom || 'Sans nom'}
                        </span>
                        <span className="sous petit">{nomAdGroup.get(a.adgroup_id) || a.adgroup_id}</span>
                      </div>
                    </td>
                    <td>
                      <DiffusionTiktok o={a} />
                    </td>
                    <ChiffresTiktok totaux={a.totaux} devise={devise} resultat={resultat(a.totaux)} />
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
