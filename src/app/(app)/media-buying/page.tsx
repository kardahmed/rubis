import type { Metadata } from 'next'
import Link from 'next/link'
import { Fragment } from 'react'
import { MenuFiltre } from '@/components/MenuFiltre'
import { Remarque } from '@/components/plan'
import { Entete, Icone, Message, classeBouton } from '@/components/ui'
import { nomBudget } from '@/lib/budgets'
import { dateFr, jourDe } from '@/lib/calculs'
import { lireBuying, lireNiveau, lireParents, periodeDe, type LigneBuying, type LigneNiveau } from '@/lib/donnees-buying'
import { formatVisuel } from '@/lib/format-visuel'
import { paramsPeriode } from '@/lib/periodes'
import { BADGES_SEGMENT, REPARTITIONS, lireRepartition, type BadgeSegment, type Segment } from '@/lib/repartitions'
import { ChoixDates } from '@/components/ChoixDates'
import { VignettePub } from '@/components/VignettePub'
import { aujourdhui } from '@/lib/calculs'
import { nombre, usd } from '@/lib/format'
import { coutParResultat, decimal, diffusionMeta, enDollarsSiPossible, objectifMeta, resultatMeta } from '@/lib/meta-libelles'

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

export default async function MediaBuying({ searchParams }: { searchParams: Promise<{ vue?: string | string[]; periode?: string | string[]; du?: string | string[]; au?: string | string[]; q?: string | string[]; compte?: string | string[]; attribuee?: string | string[]; niveau?: string | string[]; sel?: string | string[]; selas?: string | string[]; selad?: string | string[]; rep?: string | string[] }> }) {
  const sp = await searchParams
  const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
  const vue = VUES.some(([v]) => v === un(sp.vue)) ? un(sp.vue) : ''
  const periode = periodeDe(un(sp.periode), un(sp.du), un(sp.au))
  const q = un(sp.q).trim()
  const compteChoisi = un(sp.compte)
  const niveau = un(sp.niveau) === 'adsets' ? 'adsets' : un(sp.niveau) === 'ads' ? 'ads' : ''
  const liste = (v: string) => v.split(',').filter((x) => /^\d{1,32}$/.test(x))
  // La répartition demandée, et si Rubis a ces chiffres à ce niveau (campagne, ad set ou pub).
  const repChoisie = REPARTITIONS.find((r) => r.cle === un(sp.rep)) ?? null
  const niveauRep = niveau === 'adsets' ? 'adset' : niveau === 'ads' ? 'ad' : 'campagne'
  const rep = repChoisie && repChoisie.niveaux.includes(niveauRep) ? repChoisie : null
  const sel = liste(un(sp.sel))
  const selas = liste(un(sp.selas))
  const toutes = await lireBuying(periode)
  // Cocher une pub coche toute seule sa campagne et son ad set (maquette validée le 15/12/2026) : « sel » et « selas » gardent
  // ce qui est coché à la main, et ce qui vient des pubs cochées s'y ajoute à l'affichage.
  const pubsDemandees = liste(un(sp.selad))
  const parentsCoches = pubsDemandees.length || selas.length ? await lireParents(pubsDemandees, selas) : { ads: new Map<string, { campagne: string; adset: string }>(), adsets: new Map<string, string>() }
  const selad = pubsDemandees.filter((id) => parentsCoches.ads.has(id))
  const campagnesCochees = [...new Set([...sel, ...selad.map((id) => parentsCoches.ads.get(id)!.campagne)])]
  const adsetsCoches = [...new Set([...selas, ...selad.map((id) => parentsCoches.ads.get(id)!.adset)])]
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
  const adresse = (o: { vue?: string; niveau?: string; sel?: string[]; selas?: string[]; selad?: string[]; rep?: string }) => {
    const p = new URLSearchParams()
    const v = o.vue ?? vue
    const n = o.niveau ?? niveau
    const s1 = o.sel ?? sel
    const s2 = o.selas ?? selas
    const s3 = o.selad ?? selad
    if (v) p.set('vue', v)
    for (const [k, x] of paramsPeriode(periode)) p.set(k, x)
    if (q) p.set('q', q)
    if (compteChoisi) p.set('compte', compteChoisi)
    if (n) p.set('niveau', n)
    if (s1.length) p.set('sel', s1.join(','))
    if (s2.length) p.set('selas', s2.join(','))
    if (s3.length) p.set('selad', s3.join(','))
    const r = o.rep ?? repChoisie?.cle ?? ''
    if (r) p.set('rep', r)
    const s = p.toString()
    return `/media-buying${s ? `?${s}` : ''}`
  }
  // Onglet Ad sets : ceux des campagnes cochées (à la main ou par une pub), sinon de toutes les campagnes affichées.
  // Onglet Ads : celles des ad sets cochés à la main, sinon des campagnes cochées à la main, sinon toutes. La liste ne se resserre
  // donc pas quand on coche une pub, et une pub cochée reste toujours visible.
  const metaDe = (source: LigneBuying[], ids: string[]) => source.flatMap((l) => (l.meta && ids.includes(l.meta.id) ? [l.meta] : []))
  const toutesAffichees = affichees.flatMap((l) => (l.meta ? [l.meta] : []))
  const baseAdsets = campagnesCochees.length ? metaDe(cherchees, campagnesCochees) : toutesAffichees
  const baseAds = sel.length ? metaDe(cherchees, sel) : toutesAffichees
  const dansBaseAds = new Set(baseAds.map((c) => c.id))
  const campagnesDesPubs = metaDe(toutes, selad.map((id) => parentsCoches.ads.get(id)!.campagne)).filter((c) => !dansBaseAds.has(c.id))
  const lues = niveau === 'adsets' ? await lireNiveau('adset', baseAdsets, periode) : niveau === 'ads' ? await lireNiveau('ad', [...baseAds, ...campagnesDesPubs], periode) : []
  const lignesNiveau = niveau === 'ads' ? lues.filter((l) => selad.includes(l.id) || (dansBaseAds.has(l.campagne.id) && (selas.length === 0 || selas.includes(l.adset?.id ?? '')))) : lues
  const basculer = (liste: string[], id: string) => (liste.includes(id) ? liste.filter((x) => x !== id) : [...liste, id])
  // Décocher une campagne décoche ses ad sets et ses pubs ; décocher un ad set décoche ses pubs.
  const lienCampagne = (id: string) =>
    campagnesCochees.includes(id)
      ? adresse({ sel: sel.filter((x) => x !== id), selas: selas.filter((x) => parentsCoches.adsets.get(x) !== id), selad: selad.filter((x) => parentsCoches.ads.get(x)!.campagne !== id) })
      : adresse({ sel: [...sel, id] })
  const lienAdset = (id: string) => (adsetsCoches.includes(id) ? adresse({ selas: selas.filter((x) => x !== id), selad: selad.filter((x) => parentsCoches.ads.get(x)!.adset !== id) }) : adresse({ niveau: 'ads', selas: [...selas, id] }))
  const lienAd = (id: string) => adresse({ selad: basculer(selad, id) })
  // Les segments de chaque ligne affichée. Peu de lignes : tous les segments ; sinon les plus gros, et le reste regroupé.
  const parents = niveau ? lignesNiveau.map((l) => ({ id: l.id, devise: l.devise })) : affichees.flatMap((l) => (l.meta ? [{ id: l.meta.id, devise: l.meta.compte.devise }] : []))
  const repartition = rep ? await lireRepartition(rep.cle, niveauRep, parents, periode, parents.length <= 3) : null
  const segmentsDe = (id: string) => repartition?.segments.get(id) ?? []
  const decision = !!rep?.badges
  // Le premier jour dont Meta garde encore les répartitions.
  const treizeMois = new Date(Date.parse(`${aujourdhui()}T00:00:00Z`) - 395 * 86400000).toISOString().slice(0, 10)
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
            {repChoisie && <input type="hidden" name="rep" value={repChoisie.cle} />}
            {paramsPeriode(periode).map(([k, x]) => (
              <input key={k} type="hidden" name={k} value={x} />
            ))}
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
        {paramsPeriode(periode).map(([k, x]) => (
              <input key={k} type="hidden" name={k} value={x} />
            ))}
        {compteChoisi && <input type="hidden" name="compte" value={compteChoisi} />}
        {repChoisie && <input type="hidden" name="rep" value={repChoisie.cle} />}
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
          <Link href={adresse({ niveau: '' })} className={`buying-onglet${niveau === '' ? ' actif' : ''}`} scroll={false}>
            <Icone nom="megaphone" taille={16} />
            Campagnes
            {campagnesCochees.length > 0 ? (
              <span className="buying-selection">
                {campagnesCochees.length} sélectionnée{campagnesCochees.length > 1 ? 's' : ''}
              </span>
            ) : (
              <span className="sous">{affichees.length}</span>
            )}
          </Link>
          {(campagnesCochees.length > 0 || adsetsCoches.length > 0) && (
            <Link href={adresse({ sel: [], selas: [], selad: [] })} className="lien petit" aria-label="Tout décocher" scroll={false}>
              ✕
            </Link>
          )}
          <Link href={adresse({ niveau: 'adsets' })} className={`buying-onglet${niveau === 'adsets' ? ' actif' : ''}`} scroll={false}>
            <Icone nom="tableau" taille={16} />
            {adsetsCoches.length === 0 && campagnesCochees.length ? `Ad sets pour ${campagnesCochees.length} campagne${campagnesCochees.length > 1 ? 's' : ''}` : 'Ad sets'}
            {adsetsCoches.length > 0 && (
              <span className="buying-selection">
                {adsetsCoches.length} sélectionné{adsetsCoches.length > 1 ? 's' : ''}
              </span>
            )}
          </Link>
          <Link href={adresse({ niveau: 'ads' })} className={`buying-onglet${niveau === 'ads' ? ' actif' : ''}`} scroll={false}>
            <Icone nom="image" taille={16} />
            {selad.length ? 'Ads' : selas.length ? `Ads pour ${selas.length} ad set${selas.length > 1 ? 's' : ''}` : sel.length ? `Ads pour ${sel.length} campagne${sel.length > 1 ? 's' : ''}` : 'Ads'}
            {selad.length > 0 && (
              <span className="buying-selection">
                {selad.length} sélectionnée{selad.length > 1 ? 's' : ''}
              </span>
            )}
          </Link>
          <span style={{ flex: 1 }} />
          <ChoixDates chemin="/media-buying" autres={adresse({}).split('?')[1] ?? ''} cle={periode.cle} du={periode.depuis} au={periode.jusqua} jour={aujourdhui()} />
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
          <MenuFiltre
            label="Répartition"
            valeur={rep?.nom ?? 'Aucune'}
            actif={!!rep}
            radio
            droite
            choix={[
              { label: 'Aucune', href: adresse({ rep: '' }), on: !rep },
              ...REPARTITIONS.filter((r) => r.niveaux.includes(niveauRep)).map((r, i, l) => ({ label: r.nom, href: adresse({ rep: r.cle }), on: rep?.cle === r.cle, groupe: l[i - 1]?.groupe === r.groupe ? undefined : r.groupe })),
            ]}
          />
        </div>
        {niveau === 'ads' && selad.length > 0 && (
          <p className="buying-bandeau">
            {selad.length === 1 ? 'Tu as coché 1 ad : sa campagne et son ad set sont cochés tout seuls.' : `Tu as coché ${selad.length} ads : leur campagne et leur ad set sont cochés tout seuls.`} Décocher la campagne décoche ses ad sets et ses ads.
          </p>
        )}
        {niveau ? (
          <TableNiveau lignes={lignesNiveau} niveau={niveau} coche={niveau === 'adsets' ? { ids: adsetsCoches, lien: lienAdset } : { ids: selad, lien: lienAd }} segmentsDe={segmentsDe} decision={decision} />
        ) : affichees.length === 0 ? (
          <p className="sous" style={{ padding: 20 }}>
            {toutes.length === 0 ? 'Aucune campagne chez Meta pour l’instant. Relie un compte pub dans Mes informations, Meta.' : 'Aucune campagne ne correspond.'}
          </p>
        ) : (
          <div className="tableau buying-table">
            <table style={{ minWidth: 2000 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: 44 }}>
                    <span className="hors-ecran">Cocher</span>
                  </th>
                  <th scope="col" style={{ width: 60 }}>
                    <span className="hors-ecran">Allumée</span>
                  </th>
                  <th scope="col" style={{ minWidth: 320 }}>Campagne</th>
                  {decision && <th scope="col">Décision</th>}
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
                  <Fragment key={l.id + (l.plan?.id ?? '')}>
                    <Ligne l={l} coche={l.meta ? { on: campagnesCochees.includes(l.meta.id), href: lienCampagne(l.meta.id) } : null} decision={decision} />
                    {l.meta && <Segments segments={segmentsDe(l.meta.id)} devise={l.meta.compte.devise} decision={decision} fin={3} />}
                  </Fragment>
                ))}
                <tr className="total">
                  <td />
                  <td />
                  <td className="fort">
                    Résultats de {affichees.length} campagne{affichees.length > 1 ? 's' : ''}
                  </td>
                  {decision && <td />}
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
      {decision && (
        <div className="bloc badges-legende">
          {(Object.keys(BADGES_SEGMENT) as BadgeSegment[]).map((b) => (
            <div key={b}>
              <span className={`creatif-badge ${BADGES_SEGMENT[b].ton}`}>{BADGES_SEGMENT[b].nom}</span>
              <span className="petit">{BADGES_SEGMENT[b].regle}</span>
            </div>
          ))}
          <div>
            <b>Rubis ne change rien chez Meta</b>
            <span className="petit">Le badge est un conseil. Un segment dans la moyenne n’a pas de badge. Toi seul pousses ou exclus un segment.</span>
          </div>
        </div>
      )}
      {rep && repartition && repartition.segments.size === 0 && parents.length > 0 && <Remarque>Pas encore de chiffres pour « {rep.nom} » ici : Rubis lit le passé de cette répartition petit à petit, elle se remplit à chaque lecture de Meta.</Remarque>}
      {repChoisie && !rep && <Remarque>« {repChoisie.nom} » n’est pas encore lu à ce niveau : {repChoisie.cle === 'heure' ? 'les heures se voient dans l’onglet Campagnes' : 'cette répartition se voit dans les onglets Campagnes et Ad sets'}.</Remarque>}
      {rep && (rep.cle === 'wilaya' || rep.cle === 'heure') && <Remarque>Par wilaya et par heure, Meta ne donne pas les résultats faits sur le site : ces lignes montrent la dépense, les impressions, les clics et les résultats faits dans Meta.</Remarque>}
      {rep && rep.cle !== 'jour' && (!periode.depuis || periode.depuis < treizeMois) && <Remarque>Meta ne garde que 13 mois de répartitions : pour une campagne plus ancienne, leur somme est sous son total.</Remarque>}
      <Remarque>Interrupteur : pause ou reprise chez Meta, après confirmation ; le budget reste réservé dans le planning. Arrêter : la campagne passe « Terminée » dans le planning et ce qu’elle n’a pas dépensé revient au reste à répartir.</Remarque>
      {periode.depuis && <Remarque>Sur une période, la couverture et la répétition ne se calculent pas (Meta ne les additionne pas jour après jour) : choisis « Depuis le début » pour les voir.</Remarque>}
    </>
  )
}

function Case({ on, href }: { on: boolean; href: string }) {
  return (
    <Link href={href} scroll={false} className={`buying-case${on ? ' on' : ''}`} role="checkbox" aria-checked={on} aria-label={on ? 'Décocher' : 'Cocher'}>
      {on && <Icone nom="coche" taille={12} />}
    </Link>
  )
}

function Ligne({ l, coche, decision }: { l: LigneBuying; coche: { on: boolean; href: string } | null; decision: boolean }) {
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
      <td>{coche && <Case {...coche} />}</td>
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
      {decision && <td />}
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

// Les ad sets ou les pubs, avec les mêmes colonnes que les campagnes (sans objectif : il vit sur la campagne du plan).
// « coche » : ce qui est coché à ce niveau, et l'adresse qui coche ou décoche une ligne. Onglet Ads : la vignette du créatif en plus.
function TableNiveau({ lignes, niveau, coche, segmentsDe, decision }: { lignes: LigneNiveau[]; niveau: 'adsets' | 'ads'; coche: { ids: string[]; lien: (id: string) => string }; segmentsDe: (id: string) => Segment[]; decision: boolean }) {
  if (lignes.length === 0) return <p className="sous" style={{ padding: 20 }}>{niveau === 'adsets' ? 'Aucun ad set ici.' : 'Aucune pub ici.'}</p>
  const ads = niveau === 'ads'
  return (
    <>
    <div className="tableau buying-table">
      <table style={{ minWidth: ads ? 2020 : 1900 }}>
        <thead>
          <tr>
            <th scope="col" style={{ width: 44 }}><span className="hors-ecran">Cocher</span></th>
            <th scope="col" style={{ width: 60 }}><span className="hors-ecran">Allumé</span></th>
            <th scope="col" style={{ minWidth: 320 }}>{niveau === 'adsets' ? 'Ad set' : 'Ad'}</th>
            {ads && <th scope="col">Créatif</th>}
            {decision && <th scope="col">Décision</th>}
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
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => {
            const c = l.chiffres
            const d = diffusionMeta(l.etat, { masculin: niveau === 'adsets' })
            const depense = c ? enDollarsSiPossible(c.depense, l.devise, c.dollars) : null
            const cout = c ? coutParResultat(c.depense, c.dollars, c.resultats, c.resultat_type, l.devise) : null
            const b = l.budget?.jour ? { n: l.budget.jour, sous: 'Quotidien' } : l.budget?.total ? { n: l.budget.total, sous: 'Au total' } : null
            const on = l.etat === 'ACTIVE'
            const cochee = coche.ids.includes(l.id)
            const format = formatVisuel(l.creatif?.largeur ?? null, l.creatif?.hauteur ?? null)
            return (
              <Fragment key={l.id}>
              <tr className={ads && cochee ? 'ligne-cochee' : undefined}>
                <td><Case on={cochee} href={coche.lien(l.id)} /></td>
                <td>
                  <span className={`allume-meta${on ? ' on' : ''} inactif`} role="switch" aria-checked={on} aria-label={on ? 'Allumé' : 'En pause'} title="Se pilote depuis la campagne">
                    <span />
                  </span>
                </td>
                <td>
                  <div className="deux-lignes" style={{ gap: 4 }}>
                    <span className="fort" style={{ overflowWrap: 'anywhere' }}>{l.nom || 'Sans nom'}</span>
                    <span className="petit" style={{ overflowWrap: 'anywhere' }}>
                      {l.campagne.nom}
                      {l.adset ? ` › ${l.adset.nom}` : ''}
                    </span>
                    <span className="ligne" style={{ gap: 12, marginTop: 2 }}>
                      <Link href={`/campagnes/meta/${l.campagne.id}`} className="lien petit">Détail</Link>
                      <a href={`https://adsmanager.facebook.com/adsmanager/manage/${niveau === 'adsets' ? 'adsets' : 'ads'}?act=${l.compte}&${niveau === 'adsets' ? 'selected_adset_ids' : 'selected_ad_ids'}=${l.id}`} target="_blank" rel="noreferrer" className="lien petit" style={{ color: 'var(--gris)' }}>
                        Ouvrir dans Meta
                      </a>
                    </span>
                  </div>
                </td>
                {ads && (
                  <td>
                    <div className="pub-creatif">
                      <VignettePub ad={l.id} nom={l.nom} genre={l.creatif?.genre ?? ''} vignette={l.creatif?.vignette ?? ''} />
                      {l.creatif?.genre && (
                        <span className="petit">
                          {l.creatif.genre === 'video' ? 'Vidéo' : 'Image'}
                          {format && (
                            <>
                              <br />
                              {format}
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  </td>
                )}
                {decision && <td />}
                <td><span className="diffusion"><span className="point" style={{ background: d.ton === 'ok' ? 'var(--vert)' : d.ton === 'attention' ? '#c98a12' : d.ton === 'alerte' ? 'var(--sombre)' : '#c7c7cf' }} />{d.label}</span></td>
                <td className="num">{cout ? <div className="deux-lignes"><span className="fort">{cout.dit}</span>{cout.dessous && <span className="petit">{cout.dessous}</span>}</div> : VIDE}</td>
                <td className="num">{c && c.resultats !== null ? <div className="deux-lignes"><span className="fort">{nombre(c.resultats)}</span><span className="petit">{resultatMeta(c.resultat_type)}</span></div> : VIDE}</td>
                <td className="num">{b ? <div className="deux-lignes"><span className="fort">{enDollarsSiPossible(b.n, l.devise, null).dit}</span><span className="petit">{b.sous}</span></div> : niveau === 'adsets' ? <span className="petit">Sur la campagne</span> : VIDE}</td>
                <td className="num">{depense && c!.depense > 0 ? <div className="deux-lignes"><span className="fort">{depense.dit}</span>{depense.dessous && <span className="petit">{depense.dessous}</span>}</div> : VIDE}</td>
                <td className="num">{c?.impressions ? nombre(c.impressions) : VIDE}</td>
                <td className="num">{c && c.impressions ? enDollarsSiPossible((c.depense / c.impressions) * 1000, l.devise, c.dollars === null ? null : (c.dollars / c.impressions) * 1000).dit : VIDE}</td>
                <td className="num">{c?.couverture ? nombre(c.couverture) : VIDE}</td>
                <td className="num">{c?.couverture ? decimal(c.impressions / c.couverture) : VIDE}</td>
                <td className="num">{c?.impressions ? `${decimal((c.clics / c.impressions) * 100)} %` : VIDE}</td>
                <td className="num">{c?.clics_lien ? nombre(c.clics_lien) : VIDE}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{l.fin ? dateFr(jourDe(l.fin)) : 'Continue'}</td>
              </tr>
              <Segments segments={segmentsDe(l.id)} devise={l.devise} decision={decision} fin={1} creatif={ads} />
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
    {ads && <p className="petit buying-pied">Un clic sur la vignette ouvre le créatif en grand (vidéo ou image), comme dans Créatifs.</p>}
    </>
  )
}

// Les segments d'une ligne (par âge, placement, wilaya, jour…) : les mêmes colonnes, et un badge de décision quand il y en a un.
// « fin » : le nombre de colonnes vides après « Clics sur le lien » (Fin, et pour les campagnes Objectif calculé et Écart).
function Segments({ segments, devise, decision, fin, creatif = false }: { segments: Segment[]; devise: string; decision: boolean; fin: number; creatif?: boolean }) {
  return (
    <>
      {segments.map((s) => {
        const depense = enDollarsSiPossible(s.depense, devise, s.dollars)
        const cout = coutParResultat(s.depense, s.dollars, s.resultats, s.resultat_type, devise)
        return (
          <tr key={s.cle} className="ligne-segment">
            <td />
            <td />
            <td>
              <span className="segment-nom">{s.nom}</span>
            </td>
            {creatif && <td />}
            {decision && (
              <td>
                {s.badge ? (
                  <div className="segment-decision">
                    <span className={`creatif-badge ${BADGES_SEGMENT[s.badge].ton}`}>{BADGES_SEGMENT[s.badge].nom}</span>
                    <span className="petit">{s.pourquoi}</span>
                  </div>
                ) : (
                  VIDE
                )}
              </td>
            )}
            <td />
            <td className="num">{cout ? <span className="fort">{cout.dit}</span> : VIDE}</td>
            <td className="num">{s.resultats !== null ? nombre(s.resultats) : VIDE}</td>
            <td />
            <td className="num">
              {s.depense > 0 ? (
                <div className="deux-lignes">
                  <span>{depense.dit}</span>
                  <span className="petit">{Math.round(s.part * 100)} % de la dépense</span>
                </div>
              ) : (
                VIDE
              )}
            </td>
            <td className="num">{s.impressions ? nombre(s.impressions) : VIDE}</td>
            <td className="num">{s.impressions ? enDollarsSiPossible((s.depense / s.impressions) * 1000, devise, s.dollars === null ? null : (s.dollars / s.impressions) * 1000).dit : VIDE}</td>
            <td />
            <td />
            <td className="num">{s.impressions ? `${decimal((s.clics / s.impressions) * 100)} %` : VIDE}</td>
            <td className="num">{s.clics_lien ? nombre(s.clics_lien) : VIDE}</td>
            {Array.from({ length: fin }, (_, i) => (
              <td key={i} />
            ))}
          </tr>
        )
      })}
    </>
  )
}
