import type { Metadata } from 'next'
import Link from 'next/link'
import { Remarque } from '@/components/plan'
import { Entete, Icone, Message, classeBouton } from '@/components/ui'
import { nomBudget } from '@/lib/budgets'
import { dateFr, jourDe } from '@/lib/calculs'
import { PERIODES, lireBuying, periodeDe, type LigneBuying } from '@/lib/donnees-buying'
import { nombre, usd } from '@/lib/format'
import { coutParResultat, decimal, enDollarsSiPossible, objectifMeta, resultatMeta } from '@/lib/meta-libelles'

export const metadata: Metadata = { title: 'Media buying' }

const VUES: [string, string][] = [
  ['', 'Toutes les campagnes'],
  ['actives', 'Actives'],
  ['brouillons', 'Brouillons'],
  ['pause', 'En pause'],
  ['non-attribuees', 'Non attribuées'],
  ['diffuse', 'A été diffusé'],
  ['terminees', 'Terminées'],
]

const TONS: Record<LigneBuying['statut'], [string, string]> = {
  brouillon: ['Brouillon', '#c98a12'],
  active: ['Active', 'var(--vert)'],
  pause: ['En pause', '#c7c7cf'],
  terminee: ['Terminée', 'var(--gris)'],
}
const VIDE = <span className="sous">—</span>

function gestionnaire(compte: string, campagne?: string) {
  const p = new URLSearchParams({ act: compte })
  if (campagne) p.set('selected_campaign_ids', campagne)
  return `https://adsmanager.facebook.com/adsmanager/manage/campaigns?${p.toString()}`
}

// Media buying : tout ce qui est chez Meta, comme dans le gestionnaire de pubs. Les brouillons du planning arrivent ici ;
// je publie, je pilote (interrupteur, arrêter), et j'attribue à un bon de commande ce qui a été créé directement chez Meta.
const ATTRIBUEE: Record<string, string> = {
  renommee: 'Campagne attribuée : elle est dans le plan du bon de commande, et son nom a changé chez Meta.',
  ok: 'Campagne attribuée : elle est dans le plan du bon de commande. Meta n’a pas accepté le nouveau nom : elle garde son ancien nom chez Meta.',
  interne: 'Campagne attribuée à toi : sa dépense est comptée, elle ne sera jamais facturée.',
}

export default async function MediaBuying({ searchParams }: { searchParams: Promise<{ vue?: string | string[]; periode?: string | string[]; q?: string | string[]; compte?: string | string[]; attribuee?: string | string[] }> }) {
  const sp = await searchParams
  const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
  const vue = VUES.some(([v]) => v === un(sp.vue)) ? un(sp.vue) : ''
  const periode = periodeDe(PERIODES.includes(un(sp.periode)) ? un(sp.periode) : '')
  const q = un(sp.q).trim()
  const compteChoisi = un(sp.compte)
  const toutes = await lireBuying(periode)
  const comptes = [...new Map(toutes.flatMap((l) => (l.meta ? [[l.meta.compte.id, l.meta.compte] as const] : []))).values()]
  const duCompte = toutes.filter((l) => !compteChoisi || l.meta?.compte.id === compteChoisi)
  const cherchees = duCompte.filter((l) => {
    if (!q) return true
    const t = [l.meta?.nom, l.plan?.nom, l.plan?.client_nom, l.plan ? nomBudget(l.plan.budget) : '', l.meta ? objectifMeta(l.meta.objectif) : l.plan?.objectif].join(' ').toLowerCase()
    return t.includes(q.toLowerCase())
  })
  const nonAttribuee = (l: LigneBuying) => !!l.meta && !l.plan && !l.interne
  const dans = (v: string) =>
    cherchees.filter((l) =>
      v === 'actives' ? l.statut === 'active' : v === 'brouillons' ? l.statut === 'brouillon' : v === 'pause' ? l.statut === 'pause' : v === 'terminees' ? l.statut === 'terminee' : v === 'non-attribuees' ? nonAttribuee(l) : v === 'diffuse' ? (l.chiffres?.impressions ?? 0) > 0 : true,
    )
  const affichees = dans(vue)
  // À attribuer : créées directement chez Meta, et qui tournent ou ont dépensé ces 30 derniers jours.
  const aAttribuer = duCompte.filter((l) => nonAttribuee(l) && (l.statut === 'active' || (l.meta?.cree_le ?? '') >= periodeDe('30').depuis!))
  const brouillons = duCompte.filter((l) => l.statut === 'brouillon')
  const adresse = (o: { vue?: string; periode?: string }) => {
    const p = new URLSearchParams()
    const v = o.vue ?? vue
    const pe = o.periode ?? periode.cle
    if (v) p.set('vue', v)
    if (pe) p.set('periode', pe)
    if (q) p.set('q', q)
    if (compteChoisi) p.set('compte', compteChoisi)
    const s = p.toString()
    return `/media-buying${s ? `?${s}` : ''}`
  }
  // Les totaux de la vue, en dollars quand toutes les lignes ont leur conversion.
  const avecChiffres = affichees.filter((l) => l.chiffres)
  const enDollarsPartout = avecChiffres.every((l) => l.chiffres!.dollars !== null || l.chiffres!.depense === 0)
  const total = {
    dollars: avecChiffres.reduce((s, l) => s + (l.chiffres!.dollars ?? 0), 0),
    impressions: avecChiffres.reduce((s, l) => s + l.chiffres!.impressions, 0),
    clics: avecChiffres.reduce((s, l) => s + l.chiffres!.clics, 0),
    clics_lien: avecChiffres.reduce((s, l) => s + l.chiffres!.clics_lien, 0),
  }

  return (
    <>
      <Entete titre="Media buying" sous="Tout ce qui est chez Meta. Les brouillons du planning arrivent ici, ou tu crées directement et tu attribues après. Tu publies, puis tu pilotes." />
      {ATTRIBUEE[un(sp.attribuee)] && <Message genre="ok">{ATTRIBUEE[un(sp.attribuee)]}</Message>}

      <div className="ligne buying-barre">
        {comptes.length > 1 && (
          <form action="/media-buying" className="ligne" style={{ gap: 8 }}>
            {vue && <input type="hidden" name="vue" value={vue} />}
            {periode.cle && <input type="hidden" name="periode" value={periode.cle} />}
            <select name="compte" className="choix" defaultValue={compteChoisi} aria-label="Compte pub">
              <option value="">Tous les comptes pub</option>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom || c.id} (act_{c.id}, {c.devise})
                </option>
              ))}
            </select>
            <button type="submit" className={classeBouton()}>
              Afficher
            </button>
          </form>
        )}
        {comptes.length === 1 && (
          <span className="buying-etiquette">
            <Icone nom="carte" taille={16} />
            {comptes[0].nom || comptes[0].id} (act_{comptes[0].id}, {comptes[0].devise})
          </span>
        )}
        <span style={{ flex: 1 }} />
        <span className="petit">Lu chez Meta toutes les heures</span>
        {brouillons.length > 0 && (
          <Link href={brouillons.length === 1 && brouillons[0].plan ? `/campagnes/envoyer/${brouillons[0].plan.id}` : adresse({ vue: 'brouillons' })} className={classeBouton('principal')}>
            <Icone nom="envoi" />
            Vérifier et publier ({brouillons.length})
          </Link>
        )}
      </div>

      <nav className="ligne buying-filtres" aria-label="Filtrer les campagnes">
        {VUES.map(([v, label]) => {
          const n = dans(v).length
          return (
            <Link key={v} href={adresse({ vue: v })} className={`buying-filtre${vue === v ? ' actif' : ''}`} aria-current={vue === v ? 'true' : undefined} scroll={false}>
              {label}
              {v === 'non-attribuees' && n > 0 ? <span className="buying-nombre">{n}</span> : v ? <span className="sous">{n}</span> : null}
            </Link>
          )
        })}
      </nav>

      <form action="/media-buying" className="buying-recherche">
        {vue && <input type="hidden" name="vue" value={vue} />}
        {periode.cle && <input type="hidden" name="periode" value={periode.cle} />}
        {compteChoisi && <input type="hidden" name="compte" value={compteChoisi} />}
        <Icone nom="recherche" />
        <input type="search" name="q" defaultValue={q} placeholder="Rechercher par nom, client, bon de commande ou objectif" aria-label="Rechercher" />
      </form>

      {aAttribuer.length > 0 && (
        <div className="buying-alerte">
          <Icone nom="alerte" />
          <span style={{ flex: 1, minWidth: 0 }}>
            <b>
              {aAttribuer.length} campagne{aAttribuer.length > 1 ? 's' : ''} créée{aAttribuer.length > 1 ? 's' : ''} chez Meta sans bon de commande
            </b>{' '}
            <span className="sous">· rattache-les à un bon de commande pour que leur dépense soit comptée et facturée</span>
          </span>
          <Link href={adresse({ vue: 'non-attribuees' })} className={classeBouton('principal')}>
            Attribuer
          </Link>
        </div>
      )}

      <section className="bloc buying">
        <div className="ligne buying-onglets">
          <span className="buying-onglet actif">
            <Icone nom="megaphone" taille={16} />
            Campagnes <span className="sous">{affichees.length}</span>
          </span>
          <span style={{ flex: 1 }} />
          <nav className="onglets controle" aria-label="Période">
            {PERIODES.map((p) => (
              <Link key={p} href={adresse({ periode: p })} aria-current={periode.cle === p ? 'true' : undefined} scroll={false}>
                {periodeDe(p).label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="ligne buying-outils">
          {comptes.length > 0 && (
            <a href={gestionnaire(compteChoisi || comptes[0].id)} target="_blank" rel="noreferrer" className={classeBouton('principal')}>
              <Icone nom="plus" />
              Créer
            </a>
          )}
          <span className="petit">Créée chez Meta, elle arrive ici à la prochaine lecture, « Non attribuée » : tu l’attribues ensuite à un bon de commande.</span>
          <span style={{ flex: 1 }} />
          <span className="petit">
            {periode.depuis ? `Du ${dateFr(periode.depuis)} au ${dateFr(periode.jusqua)}` : `Jusqu’au ${dateFr(periode.jusqua)}`}
          </span>
        </div>
        {affichees.length === 0 ? (
          <p className="sous" style={{ padding: 20 }}>
            {toutes.length === 0 ? 'Aucune campagne chez Meta pour l’instant. Relie un compte pub dans Mes informations, Meta.' : 'Aucune campagne ne correspond.'}
          </p>
        ) : (
          <div className="tableau buying-table">
            <table style={{ minWidth: 2000 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: 60 }}>
                    <span className="hors-ecran">Allumée</span>
                  </th>
                  <th scope="col" style={{ minWidth: 320 }}>Campagne</th>
                  <th scope="col">Diffusion</th>
                  <th scope="col" className="num">Coût par résultat</th>
                  <th scope="col" className="num">Résultats</th>
                  <th scope="col" className="num">Budget</th>
                  <th scope="col" className="num">Montant dépensé</th>
                  <th scope="col" className="num">Impressions</th>
                  <th scope="col" className="num">CPM</th>
                  <th scope="col" className="num">Couverture</th>
                  <th scope="col" className="num">Répétition</th>
                  <th scope="col" className="num">CTR (tous)</th>
                  <th scope="col" className="num">Clics sur le lien</th>
                  <th scope="col">Fin</th>
                  <th scope="col" className="num">Objectif calculé</th>
                  <th scope="col" className="num">Écart</th>
                </tr>
              </thead>
              <tbody>
                {affichees.map((l) => (
                  <Ligne key={l.id + (l.plan?.id ?? '')} l={l} />
                ))}
                <tr className="total">
                  <td />
                  <td className="fort">
                    Résultats de {affichees.length} campagne{affichees.length > 1 ? 's' : ''}
                  </td>
                  <td />
                  <td className="num">
                    <span className="petit">Objectifs différents</span>
                  </td>
                  <td />
                  <td />
                  <td className="num fort">{enDollarsPartout ? usd(total.dollars) : VIDE}</td>
                  <td className="num">{nombre(total.impressions)}</td>
                  <td className="num">{enDollarsPartout && total.impressions ? usd((total.dollars / total.impressions) * 1000) : VIDE}</td>
                  <td />
                  <td />
                  <td className="num">{total.impressions ? `${decimal((total.clics / total.impressions) * 100)} %` : VIDE}</td>
                  <td className="num">{nombre(total.clics_lien)}</td>
                  <td />
                  <td />
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>
      <Remarque>Interrupteur : pause ou reprise chez Meta, après confirmation ; le budget reste réservé dans le planning. Arrêter : la campagne passe « Terminée » dans le planning et ce qu’elle n’a pas dépensé revient au reste à répartir.</Remarque>
      {periode.depuis && <Remarque>Sur une période, la couverture et la répétition ne se calculent pas (Meta ne les additionne pas jour après jour) : choisis « Depuis le début » pour les voir.</Remarque>}
    </>
  )
}

function Ligne({ l }: { l: LigneBuying }) {
  const p = l.plan
  const m = l.meta
  const devise = m?.compte.devise ?? 'USD'
  const c = l.chiffres
  const nom = m?.nom || p?.nom || 'Campagne sans nom'
  const editeur = p ? `/clients/${p.budget.client_id}/budgets/${p.budget.id}/editeur?campagne=${p.id}` : null
  const basculer = p && p.meta_publiee_le && p.etat !== 'terminee' ? `/plan/actions?id=${p.id}` : null
  const on = l.statut === 'active'
  const depense = c ? enDollarsSiPossible(c.depense, devise, c.dollars) : null
  const cout = c ? coutParResultat(c.depense, c.dollars, c.resultats, c.resultat_type, devise) : null
  const budget = l.budgetMeta?.jour ? { n: l.budgetMeta.jour, sous: 'Quotidien' } : l.budgetMeta?.total ? { n: l.budgetMeta.total, sous: 'Au total' } : p ? { n: p.budget_usd, sous: 'Au total, prévu' } : null
  const budgetDit = budget ? (l.budgetMeta && (l.budgetMeta.jour || l.budgetMeta.total) ? enDollarsSiPossible(budget.n, devise, null).dit : usd(budget.n)) : null
  const cpm = c && c.impressions ? enDollarsSiPossible((c.depense / c.impressions) * 1000, devise, c.dollars === null ? null : (c.dollars / c.impressions) * 1000).dit : null
  const rond = (
    <span className={`allume-meta${on ? ' on' : ''}${basculer ? '' : ' inactif'}`} role="switch" aria-checked={on} aria-label={on ? 'Allumée : mettre en pause' : 'En pause : allumer'}>
      <span />
    </span>
  )
  return (
    <tr className={l.statut === 'brouillon' ? 'ligne-brouillon' : l.statut === 'terminee' ? 'ligne-suivie' : !p && m && !l.interne ? 'ligne-libre' : undefined}>
      <td>{basculer ? <Link href={basculer} title={on ? 'Mettre en pause chez Meta' : 'Allumer chez Meta'}>{rond}</Link> : <span title={p ? 'Pas encore publiée' : 'Attribue-la pour la piloter d’ici'}>{rond}</span>}</td>
      <td>
        <div className="deux-lignes" style={{ gap: 4 }}>
          {m ? (
            <Link href={`/campagnes/meta/${m.id}`} className="fort" style={{ color: 'inherit', overflowWrap: 'anywhere' }}>
              {nom}
            </Link>
          ) : (
            <span className="fort" style={{ overflowWrap: 'anywhere' }}>{nom}</span>
          )}
          <span className="petit">
            {!p && m && !l.interne && <span className="buying-libre">Non attribuée</span>}
            {l.interne && <span className="buying-interne">Interne</span>}
            {p ? `${p.client_nom} · ${nomBudget(p.budget)}` : l.interne ? 'Campagne à moi, jamais facturée' : 'Créée chez Meta'}
            {m ? ` · ${objectifMeta(m.objectif)}` : ''}
          </span>
          <span className="ligne" style={{ gap: 12, marginTop: 4, flexWrap: 'wrap' }}>
            {l.statut === 'brouillon' && p && (
              <>
                <Link href={`/campagnes/envoyer/${p.id}`} className={classeBouton('principal')}>
                  <Icone nom="envoi" />
                  Publier
                </Link>
                {editeur && (
                  <Link href={editeur} className="lien petit">
                    Modifier
                  </Link>
                )}
              </>
            )}
            {!p && m && !l.interne && (
              <Link href={`/media-buying/attribuer?meta=${m.id}`} className={classeBouton('principal')}>
                <Icone nom="clients" />
                Attribuer
              </Link>
            )}
            {l.interne && m && (
              <Link href={`/media-buying/attribuer?meta=${m.id}`} className="lien petit">
                Changer l’attribution
              </Link>
            )}
            {p && l.statut !== 'brouillon' && l.statut !== 'terminee' && (
              <>
                {editeur && (
                  <Link href={editeur} className="lien petit">
                    Modifier
                  </Link>
                )}
                <Link href={`/plan/actions?id=${p.id}`} className="lien petit">
                  Arrêter
                </Link>
              </>
            )}
            {p && l.statut === 'terminee' && (
              <Link href={`/plan/relancer-terminee?id=${p.id}`} className="lien petit">
                Relancer depuis le planning
              </Link>
            )}
            {m && (
              <a href={gestionnaire(m.compte.id, m.id)} target="_blank" rel="noreferrer" className="lien petit" style={{ color: 'var(--gris)' }}>
                Ouvrir dans Meta
              </a>
            )}
          </span>
        </div>
      </td>
      <td>
        <span className="diffusion">
          <span className="point" style={{ background: TONS[l.statut][1] }} />
          {TONS[l.statut][0]}
        </span>
      </td>
      <td className="num">
        {cout ? (
          <div className="deux-lignes">
            <span className="fort">{cout.dit}</span>
            {cout.dessous && <span className="petit">{cout.dessous}</span>}
          </div>
        ) : (
          VIDE
        )}
      </td>
      <td className="num">
        {c && c.resultats !== null ? (
          <div className="deux-lignes">
            <span className="fort">{nombre(c.resultats)}</span>
            <span className="petit">{resultatMeta(c.resultat_type)}</span>
          </div>
        ) : (
          VIDE
        )}
      </td>
      <td className="num">
        {budgetDit ? (
          <div className="deux-lignes">
            <span className="fort">{budgetDit}</span>
            <span className="petit">{budget!.sous}</span>
          </div>
        ) : (
          VIDE
        )}
      </td>
      <td className="num">
        {depense && c!.depense > 0 ? (
          <div className="deux-lignes">
            <span className="fort">{depense.dit}</span>
            {depense.dessous && <span className="petit">{depense.dessous}</span>}
          </div>
        ) : (
          VIDE
        )}
      </td>
      <td className="num">{c?.impressions ? nombre(c.impressions) : VIDE}</td>
      <td className="num">{cpm ?? VIDE}</td>
      <td className="num">{c?.couverture ? nombre(c.couverture) : VIDE}</td>
      <td className="num">{c?.couverture ? decimal(c.impressions / c.couverture) : VIDE}</td>
      <td className="num">{c?.impressions ? `${decimal((c.clics / c.impressions) * 100)} %` : VIDE}</td>
      <td className="num">{c?.clics_lien ? nombre(c.clics_lien) : VIDE}</td>
      <td style={{ whiteSpace: 'nowrap' }}>{m?.fin ? dateFr(jourDe(m.fin)) : p?.etat === 'terminee' && p.arretee_le ? dateFr(p.arretee_le) : 'Continue'}</td>
      <td className="num">{p ? <div className="deux-lignes"><span className="fort">{nombre(p.objectif_calcule)}</span></div> : VIDE}</td>
      <td className="num">
        {p && c && c.resultats !== null && p.objectif_calcule > 0 ? (
          <span className="fort" style={{ color: c.resultats >= p.objectif_calcule ? 'var(--vert)' : 'inherit' }}>
            {c.resultats - p.objectif_calcule >= 0 ? '+' : ''}
            {nombre(c.resultats - p.objectif_calcule)}
          </span>
        ) : (
          VIDE
        )}
      </td>
    </tr>
  )
}
