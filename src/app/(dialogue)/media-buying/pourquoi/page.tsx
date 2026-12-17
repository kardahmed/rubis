import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { classeBouton } from '@/components/ui'
import { periodeAvant, periodeDe } from '@/lib/donnees-buying'
import { lirePourquoi, type JourCout } from '@/lib/donnees-pourquoi'
import { nombre } from '@/lib/format'
import { enDollarsSiPossible, resultatMeta } from '@/lib/meta-libelles'
import { direDates } from '@/lib/periodes'
import { decomposer, direPart, nomCause, phraseCause, verdict, type Cause, type Sommes } from '@/lib/pourquoi'

export const metadata: Metadata = { title: 'Pourquoi le coût a bougé' }

// Un résultat au singulier : « prospects » → « prospect », « personnes touchées » → « personne touchée ».
// Un nom que Rubis ne connaît pas (un code de Meta) reste « résultat ».
function unResultat(pluriel: string) {
  if (/[._]/.test(pluriel) || !pluriel) return 'résultat'
  const [premier, second, ...reste] = pluriel.split(' ')
  const sing = (m: string) => (m.length > 3 && m.endsWith('s') ? m.slice(0, -1) : m)
  return [sing(premier), second && /ées?$|és$/.test(second) ? sing(second) : second, ...reste].filter(Boolean).join(' ')
}
const unDecimale = (n: number) => n.toFixed(1).replace('.', ',')
const deuxDecimales = (n: number) => n.toFixed(2).replace('.', ',')
const jourCourt = (jour: string) => `${jour.slice(8, 10)}/${jour.slice(5, 7)}`

// « Pourquoi le coût a bougé » (ligne 5, maquette validée le 15/12/2026) : le coût d'une campagne, d'un ad set ou d'une pub,
// comparé à la période d'avant et découpé en trois causes. Rubis dit laquelle pèse le plus, et rappelle ce qui a été changé.
export default async function Pourquoi({ searchParams }: { searchParams: Promise<{ niveau?: string | string[]; id?: string | string[]; periode?: string | string[]; du?: string | string[]; au?: string | string[]; retour?: string | string[]; client?: string | string[] }> }) {
  const sp = await searchParams
  const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
  const niveau = un(sp.niveau) === 'adset' ? 'adset' : un(sp.niveau) === 'ad' ? 'ad' : 'campagne'
  const id = un(sp.id)
  if (!/^\d{1,32}$/.test(id)) notFound()
  const periode = periodeDe(un(sp.periode), un(sp.du), un(sp.au))
  const avant = periodeAvant(periode)
  // Le retour : la même vue de Media buying, avec ses filtres. Rien d'autre qu'une suite de filtres ne passe.
  // Ouverte depuis la fiche d'un client (onglet Ads) : on y revient.
  const depuis = /^[0-9a-f-]{36}$/.test(un(sp.client)) ? `/clients/${un(sp.client)}` : '/media-buying'
  const retour = /^[A-Za-z0-9=&,._%-]{0,1500}$/.test(un(sp.retour)) && un(sp.retour) ? `${depuis}?${un(sp.retour)}` : depuis
  const fermer = (
    <div className="actions">
      <Link href={retour} className={classeBouton()} scroll={false}>
        Fermer
      </Link>
    </div>
  )
  if (!avant || !periode.depuis) {
    return (
      <>
        <h1>Pourquoi le coût a bougé</h1>
        <p className="sous">Choisis une période (7 derniers jours, ce mois-ci…) : « depuis le début » n’a pas de période d’avant à comparer.</p>
        {fermer}
      </>
    )
  }
  const lu = await lirePourquoi(niveau, id, periode, avant)
  if (!lu) notFound()

  const somme = (jours: JourCout[]): Sommes => jours.reduce((s, j) => ({ depense: s.depense + j.depense, impressions: s.impressions + j.impressions, clics: s.clics + j.clics, clics_lien: s.clics_lien + j.clics_lien, resultats: s.resultats + j.resultats }), { depense: 0, impressions: 0, clics: 0, clics_lien: 0, resultats: 0 })
  const joursAvant = lu.jours.filter((j) => j.jour < periode.depuis!)
  const joursApres = lu.jours.filter((j) => j.jour >= periode.depuis!)
  const d = decomposer(somme(joursAvant), somme(joursApres), lu.type)
  const argent = (n: number, fin = true) => enDollarsSiPossible(n, lu.enDollars ? 'USD' : lu.devise, null, fin).dit
  // Un code de Meta que Rubis ne sait pas dire reste « résultats ».
  const resultats = /[._]/.test(resultatMeta(lu.type)) ? 'résultats' : resultatMeta(lu.type)
  const dates = `${direDates(periode.depuis, periode.jusqua)} comparé au${avant.depuis === avant.jusqua ? '' : 'x'} ${direDates(avant.depuis!, avant.jusqua)}`
  const entete = (
    <div className="deux-lignes">
      <h1>Pourquoi le coût a bougé</h1>
      <p className="sous" style={{ overflowWrap: 'anywhere' }}>
        {lu.nom || 'Sans nom'} · {dates}
      </p>
    </div>
  )
  if (!d) {
    return (
      <div className="pourquoi">
        {entete}
        <p className="pourquoi-verdict neutre">Pas de coût à comparer : il faut des résultats et de la dépense sur les deux périodes ({direDates(avant.depuis!, avant.jusqua)} et {direDates(periode.depuis, periode.jusqua)}).</p>
        {fermer}
      </div>
    )
  }
  const hausse = d.cout.pct > 0
  const v = verdict(d)
  const dire = (c: Cause, n: number) => (c.cle === 'enchere' ? argent(n, false) : c.cle === 'creatif' ? `${deuxDecimales(n * 100)} %` : `${unDecimale(n * 100)} %`)
  // Une enchère ou un coût qui monte se dégrade ; un CTR ou un taux qui monte s'améliore.
  const ton = (c: Cause) => (Math.abs(c.pct) < 3 ? 'neutre' : (c.cle === 'enchere' ? c.pct > 0 : c.pct < 0) ? 'mauvais' : 'bon')

  return (
    <div className="pourquoi">
      {entete}
      <div className="pourquoi-cout">
        <div className="deux-lignes">
          <span className="petit">Coût par {unResultat(resultats)}</span>
          <span className="pourquoi-avant-apres">
            {argent(d.cout.avant)} → {argent(d.cout.apres)}
          </span>
        </div>
        <span className={`pourquoi-pct ${d.stable ? 'neutre' : hausse ? 'mauvais' : 'bon'}`}>{d.stable ? '= stable' : `${hausse ? '+' : '−'} ${nombre(Math.abs(d.cout.pct))} %`}</span>
      </div>
      {d.causes.length > 0 && !d.stable && (
        <div className="pile" style={{ gap: 8 }}>
          {d.causes.map((c) => (
            <div key={c.cle} className="pourquoi-cause">
              <div className="deux-lignes" style={{ flex: 1, minWidth: 0 }}>
                <b>{nomCause(c.cle)}</b>
                <span className="petit">{phraseCause(c, resultats)}</span>
              </div>
              <div className="deux-lignes pourquoi-valeurs">
                <span className="fort">
                  {dire(c, c.avant)} → {dire(c, c.apres)}
                </span>
                <span className={`ecart ${ton(c)}`}>{Math.abs(c.pct) < 3 ? '= stable' : `${c.pct > 0 ? '▲' : '▼'} ${nombre(Math.abs(c.pct))} %`}</span>
              </div>
              <div className="pourquoi-part">
                <span className="petit">
                  <b>{nombre(Math.abs(c.part))} %</b> {direPart(c, hausse)}
                </span>
                <div className="pourquoi-jauge" aria-hidden="true">
                  <div style={{ width: `${Math.min(Math.abs(c.part), 100)}%` }} className={c.part < 0 ? 'contre' : undefined} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className={`pourquoi-verdict ${v.ton}`}>{v.texte}</p>
      <div className="pile" style={{ gap: 10 }}>
        <b>Ce qui a changé ces jours-là</b>
        {lu.changements.length === 0 ? (
          <span className="petit">Rien dans le journal de Meta sur cette période : ni budget, ni ciblage, ni pub modifiés.</span>
        ) : (
          lu.changements.map((c, i) => (
            <div key={i} className="pourquoi-fait">
              <span className="sous">{jourCourt(c.jour)}</span>
              <span style={{ overflowWrap: 'anywhere' }}>{c.texte}</span>
            </div>
          ))
        )}
      </div>
      <Courbe jours={lu.jours} depuis={periode.depuis} avant={avant.depuis!} jusqua={periode.jusqua} argent={argent} resultat={unResultat(resultats)} moyennes={[d.cout.avant, d.cout.apres]} changement={lu.changements[0] ?? null} />
      <div className="ligne entre" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <span className="petit" style={{ maxWidth: 470 }}>
          {d.clics ? `Après le clic = résultats ÷ ${d.clics === 'lien' ? 'clics sur le lien' : 'clics (tous)'}. Enchère = CPM. Créatif = CTR${d.clics === 'lien' ? ' du lien' : ''}. ` : ''}
          Les changements viennent du journal de Meta.
        </span>
        <Link href={retour} className={classeBouton()} scroll={false}>
          Fermer
        </Link>
      </div>
    </div>
  )
}

// Le coût de chaque jour, sur les deux périodes : celle d'après est sur fond gris, avec la moyenne de chacune dessous.
// Un jour sans résultat n'a pas de point. Le trait pointillé marque le premier changement du journal.
function Courbe({ jours, avant, depuis, jusqua, argent, resultat, moyennes, changement }: { jours: JourCout[]; avant: string; depuis: string; jusqua: string; argent: (n: number, fin?: boolean) => string; resultat: string; moyennes: [number, number]; changement: { jour: string; texte: string } | null }) {
  const tous: string[] = []
  for (let t = Date.parse(`${avant}T00:00:00Z`); t <= Date.parse(`${jusqua}T00:00:00Z`); t += 86400000) tous.push(new Date(t).toISOString().slice(0, 10))
  if (tous.length < 2 || tous.length > 190) return null
  const parJour = new Map(jours.map((j) => [j.jour, j]))
  const points = tous.map((jour, i) => {
    const j = parJour.get(jour)
    return { jour, i, cout: j && j.resultats > 0 && j.depense > 0 ? j.depense / j.resultats : null }
  })
  const valeurs = points.flatMap((p) => (p.cout === null ? [] : [p.cout]))
  if (valeurs.length < 2) return null
  const L = 62
  const W = 640
  const H = 190
  const HAUT = 26
  const BAS = 34
  const max = Math.max(...valeurs, ...moyennes) * 1.08
  const min = Math.min(...valeurs, ...moyennes) * 0.92
  const x = (i: number) => L + (i * (W - L - 18)) / (tous.length - 1)
  const y = (v: number) => HAUT + ((max - v) / (max - min || 1)) * (H - HAUT - BAS)
  const premier = tous.indexOf(depuis)
  const reperes = [min + (max - min) * 0.25, min + (max - min) * 0.75]
  // Un trait relie les jours qui se suivent ; un jour sans résultat coupe le trait.
  const traits: string[] = []
  let courant: string[] = []
  for (const p of points) {
    if (p.cout === null) {
      if (courant.length > 1) traits.push(courant.join(' '))
      courant = []
    } else courant.push(`${x(p.i).toFixed(1)},${y(p.cout).toFixed(1)}`)
  }
  if (courant.length > 1) traits.push(courant.join(' '))
  const marque = changement ? tous.indexOf(changement.jour) : -1
  const petit = tous.length > 31
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Coût par ${resultat} de chaque jour, du ${jourCourt(avant)} au ${jourCourt(jusqua)}`} className="pourquoi-courbe">
      <rect x={x(premier) - 6} y={HAUT - 8} width={x(tous.length - 1) - x(premier) + 14} height={H - HAUT - BAS + 16} rx="12" fill="var(--surface-2)" />
      {reperes.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - 10} y1={y(v)} y2={y(v)} stroke="var(--filet)" strokeWidth="1" />
          <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--gris)">
            {argent(v)}
          </text>
        </g>
      ))}
      {marque >= 0 && (
        <g>
          <line x1={x(marque)} x2={x(marque)} y1={HAUT - 4} y2={H - BAS + 4} stroke="var(--rouge)" strokeWidth="1.5" strokeDasharray="4 4" />
          <text x={marque > tous.length * 0.45 ? x(marque) - 8 : x(marque) + 8} y={HAUT + 4} textAnchor={marque > tous.length * 0.45 ? 'end' : 'start'} fontSize="11" fontWeight="600" fill="var(--rouge-profond)">
            {jourCourt(changement!.jour)} : {changement!.texte.length > 44 ? `${changement!.texte.slice(0, 43)}…` : changement!.texte}
          </text>
        </g>
      )}
      {traits.map((t) => (
        <polyline key={t} points={t} fill="none" stroke="var(--encre)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {points.map((p) =>
        p.cout === null ? null : (
          <circle key={p.jour} cx={x(p.i).toFixed(1)} cy={y(p.cout).toFixed(1)} r={petit ? 2.5 : 4} fill="var(--encre)" stroke="#fff" strokeWidth={petit ? 1 : 2}>
            <title>
              {jourCourt(p.jour)} : {argent(p.cout)} par {resultat}
            </title>
          </circle>
        ),
      )}
      <text x={(x(0) + x(Math.max(premier - 1, 0))) / 2} y={H - 10} textAnchor="middle" fontSize="11" fill="var(--gris)">
        {direDates(avant, tous[Math.max(premier - 1, 0)])} · {argent(moyennes[0])}
      </text>
      <text x={(x(premier) + x(tous.length - 1)) / 2} y={H - 10} textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--encre)">
        {direDates(depuis, jusqua)} · {argent(moyennes[1])}
      </text>
    </svg>
  )
}
