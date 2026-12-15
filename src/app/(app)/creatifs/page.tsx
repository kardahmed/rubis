import type { Metadata } from 'next'
import Link from 'next/link'
import { Remarque } from '@/components/plan'
import { Entete, Icone, Tuiles, classeBouton } from '@/components/ui'
import { BADGES, comparerParNom, lireCreatifs, type Badge, type Note, type Pub } from '@/lib/creatifs'
import { periodeDe } from '@/lib/donnees-buying'
import { paramsPeriode } from '@/lib/periodes'
import { ChoixDates } from '@/components/ChoixDates'
import { aujourdhui } from '@/lib/calculs'
import { listerCampagnesMeta } from '@/lib/donnees-campagnes-meta'
import { jetonMeta } from '@/lib/donnees-meta'
import { nombre } from '@/lib/format'
import { enDollars, objectifMeta, resultatMeta } from '@/lib/meta-libelles'
import { utilisateur } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Créatifs' }

const pct = (x: number | null, d = 1) => (x == null ? '—' : `${(x * 100).toFixed(d).replace('.', ',')} %`)
const NOTES: Record<NonNullable<Note>, string> = { forte: 'Forte', moyenne: 'Moyenne', faible: 'Faible' }

function Pastille({ label, note, valeur }: { label: string; note: Note; valeur: string }) {
  return (
    <div className="creatif-pastille">
      <span className="petit">{label}</span>
      <span className={`creatif-note ${note ?? 'aucune'}`}>
        <span className="barres" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        {note ? NOTES[note] : 'Pas notée'}
      </span>
      <span className="petit">{valeur}</span>
    </div>
  )
}

function Tuile({ p, unite }: { p: Pub; unite: string }) {
  const b = BADGES[p.badge]
  return (
    <article className="creatif">
      <div className="ligne" style={{ gap: 12, alignItems: 'flex-start' }}>
        <div className={`creatif-vignette ${p.genre}`}>
          {p.vignette ? (
            // Vignette servie par Meta : pas par l'optimiseur d'images.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.vignette} alt="" />
          ) : (
            <Icone nom="image" />
          )}
          {p.genre && <span className="creatif-genre">{p.genre === 'video' ? 'Vidéo' : 'Image'}</span>}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="ligne" style={{ gap: 6, alignItems: 'flex-start' }}>
            {p.rang && <span className="creatif-rang">{p.rang}</span>}
            <span className="fort" style={{ overflowWrap: 'anywhere' }}>{p.nom || 'Pub sans nom'}</span>
          </div>
          <div className="ligne" style={{ gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
            {p.concept && <span className="creatif-etiquette">{p.concept}</span>}
            {p.personne && <span className="creatif-etiquette">{p.personne}</span>}
          </div>
          {p.texte && <p className="petit" style={{ margin: '6px 0 0' }}>« {p.texte.slice(0, 90)}{p.texte.length > 90 ? '…' : ''} »</p>}
        </div>
      </div>
      <div className="creatif-verdict">
        <span className={`creatif-badge ${b.ton}`}>{b.nom}</span>
        <span className="petit">{p.pourquoi}</span>
        <span className="petit fort">{b.faire}</span>
      </div>
      <div className="creatif-chiffres">
        <div>
          <span className="petit">{unite}</span>
          <b>{nombre(p.resultats)}</b>
        </div>
        <div>
          <span className="petit">Coût par résultat</span>
          <b>{p.resultats >= 10 && p.cout != null ? enDollars(p.cout) : '—'}</b>
        </div>
        <div>
          <span className="petit">Dépensé</span>
          <b>{enDollars(p.dollars)}</b>
          <span className="petit">{pct(p.part, 0)} de l’ad set</span>
        </div>
        <div>
          <span className="petit">Diffusion</span>
          <b>{p.etat === 'ACTIVE' ? 'Active' : 'En pause'}</b>
        </div>
      </div>
      <div className="creatif-pastilles">
        {p.genre === 'video' ? (
          <>
            <Pastille label="Accroche" note={p.notes.accroche} valeur={`≈ ${pct(p.accroche)}`} />
            <Pastille label="Tenue" note={p.notes.tenue} valeur={`≈ ${pct(p.tenue)}`} />
            <Pastille label="Appel" note={p.notes.appel} valeur={pct(p.appel, 2)} />
          </>
        ) : (
          <>
            <Pastille label="Appel" note={p.notes.appel} valeur={pct(p.appel, 2)} />
            <div className="creatif-pastille">
              <span className="petit">Clics sur le lien</span>
              <b>{nombre(p.chiffres?.clics_lien ?? 0)}</b>
            </div>
            <div className="creatif-pastille">
              <span className="petit">Répétition</span>
              <b>{p.chiffres?.couverture ? (p.chiffres.impressions / p.chiffres.couverture).toFixed(2).replace('.', ',') : '—'}</b>
            </div>
          </>
        )}
      </div>
    </article>
  )
}

// Créatifs : le mur des pubs d'une campagne, par ad set, avec leurs badges ; les comparaisons par nommage ; la rétention des vidéos.
export default async function Creatifs({ searchParams }: { searchParams: Promise<{ campagne?: string | string[]; periode?: string | string[]; du?: string | string[]; au?: string | string[]; badge?: string | string[]; genre?: string | string[] }> }) {
  const sp = await searchParams
  const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
  const metas = (await listerCampagnesMeta()).filter((m) => (m.totaux?.depense ?? 0) > 0)
  const c = metas.find((m) => m.id === un(sp.campagne)) ?? metas[0]
  const periode = periodeDe(un(sp.periode), un(sp.du), un(sp.au))
  const { id: moi } = await utilisateur()
  const jeton = moi ? await jetonMeta(moi) : null
  if (!c)
    return (
      <>
        <Entete titre="Créatifs" sous="Tes pubs, côte à côte avec leurs chiffres." />
        <p className="sous">Aucune campagne avec de la dépense chez Meta pour l’instant.</p>
      </>
    )
  const adsets = await lireCreatifs(c, periode, jeton)
  const toutes = adsets.flatMap((s) => s.pubs)
  const filtreBadge = Object.keys(BADGES).includes(un(sp.badge)) ? (un(sp.badge) as Badge) : null
  const filtreGenre = un(sp.genre) === 'video' || un(sp.genre) === 'image' ? un(sp.genre) : ''
  const garde = (p: Pub) => (!filtreBadge || p.badge === filtreBadge) && (!filtreGenre || p.genre === filtreGenre)
  const adresse = (o: Record<string, string>) => {
    const p = new URLSearchParams({ campagne: c.id, ...Object.fromEntries(paramsPeriode(periode)), ...(filtreBadge ? { badge: filtreBadge } : {}), ...(filtreGenre ? { genre: filtreGenre } : {}), ...o })
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k)
    return `/creatifs?${p.toString()}`
  }
  const dollars = toutes.reduce((s, p) => s + p.dollars, 0)
  const resultats = toutes.reduce((s, p) => s + p.resultats, 0)
  const unite = resultatMeta(toutes.find((p) => p.chiffres?.resultat_type)?.chiffres?.resultat_type ?? '') || 'Résultats'
  const videos = toutes.filter((p) => p.genre === 'video').length
  const parBadge = (Object.keys(BADGES) as Badge[]).map((b) => [b, toutes.filter((p) => p.badge === b).length] as const).filter(([, n]) => n > 0)
  const aRegarder = toutes.find((p) => p.badge === 'baisse' || p.badge === 'fatigue' || p.badge === 'couper')
  const volume = toutes.filter((p) => p.badge === 'volume').sort((a, b) => b.part - a.part)[0]
  const concepts = comparerParNom(adsets, 'concept')
  const personnes = comparerParNom(adsets, 'personne')
  const retenues = toutes.filter((p) => p.retention)

  return (
    <>
      <Entete titre="Créatifs" sous={`Tes pubs, côte à côte avec leurs chiffres. ${periode.depuis ? `Du ${periode.depuis.split('-').reverse().join('/')} au ${periode.jusqua.split('-').reverse().join('/')}.` : 'Depuis le début de la campagne.'}`} />
      <form action="/creatifs" className="ligne" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
        <div className="champ" style={{ flex: '1 1 420px' }}>
          <label htmlFor="campagne">Campagne</label>
          <select id="campagne" name="campagne" className="choix" defaultValue={c.id}>
            {metas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nom} {m.plan ? `· ${m.plan.client_nom}` : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="champ moyen">
          <label>Période</label>
          <ChoixDates chemin="/creatifs" autres={adresse({}).split('?')[1] ?? ''} cle={periode.cle} du={periode.depuis} au={periode.jusqua} jour={aujourdhui()} />
        </div>
        <button type="submit" className={classeBouton()}>
          Afficher
        </button>
      </form>

      <Tuiles
        chiffres={[
          { label: 'Pubs', valeur: String(toutes.length), note: `${videos} vidéo${videos > 1 ? 's' : ''}, ${toutes.length - videos} image${toutes.length - videos > 1 ? 's' : ''}, ${adsets.length} ad set${adsets.length > 1 ? 's' : ''}` },
          { label: unite, valeur: nombre(resultats), note: c.plan ? `${c.plan.client_nom} · ${c.plan.budget_nom}` : 'Campagne sans bon de commande' },
          { label: 'Dépensé', valeur: enDollars(dollars), note: objectifMeta(c.objectif) },
          { label: 'Coût par résultat', valeur: resultats ? enDollars(dollars / resultats) : '—', note: 'sur toute la campagne' },
        ]}
      />

      <section className="bloc pile">
        <h2>Le mur</h2>
        {(aRegarder || volume) && (
          <p style={{ margin: 0 }}>
            {aRegarder && (
              <>
                À regarder d’abord : <b>{aRegarder.nom}</b>. {aRegarder.pourquoi}{' '}
              </>
            )}
            {volume && (
              <>
                <b>{volume.nom}</b> porte {pct(volume.part, 0)} du budget de son ad set.
              </>
            )}
          </p>
        )}
        <nav className="onglets controle" aria-label="Filtrer par badge">
          <Link href={adresse({ badge: '' })} aria-current={!filtreBadge ? 'true' : undefined} scroll={false}>
            Toutes <span>{toutes.length}</span>
          </Link>
          {parBadge.map(([b, n]) => (
            <Link key={b} href={adresse({ badge: b })} aria-current={filtreBadge === b ? 'true' : undefined} scroll={false}>
              {BADGES[b].nom} <span>{n}</span>
            </Link>
          ))}
        </nav>
        <nav className="onglets controle" aria-label="Vidéos ou images">
          {[
            ['', 'Tout'],
            ['video', 'Vidéos'],
            ['image', 'Images'],
          ].map(([g, l]) => (
            <Link key={g} href={adresse({ genre: g })} aria-current={filtreGenre === g ? 'true' : undefined} scroll={false}>
              {l}
            </Link>
          ))}
        </nav>
        {adsets.map((s) => {
          const pubs = s.pubs.filter(garde)
          if (pubs.length === 0) return null
          return (
            <div key={s.id} className="pile" style={{ gap: 12 }}>
              <div className="ligne entre" style={{ flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
                <div>
                  <span className="petit">Ad set</span> <span className="fort">{s.nom}</span>
                  <div className="petit">{s.pubs.length} pub{s.pubs.length > 1 ? 's' : ''}</div>
                </div>
                <div className="ligne" style={{ gap: 20 }}>
                  <div className="deux-lignes">
                    <span className="petit">Dépensé</span>
                    <b>{enDollars(s.dollars)}</b>
                  </div>
                  <div className="deux-lignes">
                    <span className="petit">{unite}</span>
                    <b>{nombre(s.resultats)}</b>
                  </div>
                  <div className="deux-lignes">
                    <span className="petit">Coût par résultat</span>
                    <b>{s.cout ? enDollars(s.cout) : '—'}</b>
                  </div>
                  <div className="deux-lignes">
                    <span className="petit">Accroche des vidéos</span>
                    <b>{pct(s.accroche)}</b>
                  </div>
                </div>
              </div>
              <div className="creatifs-mur">
                {pubs.map((p) => (
                  <Tuile key={p.id} p={p} unite={unite} />
                ))}
              </div>
            </div>
          )
        })}
        <Remarque>Le numéro est le rang dans l’ad set, au coût par résultat sur la période. On ne compare que dans un même ad set ; sous 10 résultats, pas de verdict. Accroche = vues de 3 s pour 100 impressions ; tenue = ThruPlay pour 100 vues de 3 s ; appel = résultats pour 100 clics sur le lien.</Remarque>
      </section>

      <section className="bloc pile">
        <h2>Les badges</h2>
        <div className="tableau">
          <table>
            <thead>
              <tr>
                <th scope="col">Badge</th>
                <th scope="col">La règle</th>
                <th scope="col">Quoi faire</th>
                <th scope="col" className="num">Dans cette campagne</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(BADGES) as Badge[]).map((b) => (
                <tr key={b}>
                  <td>
                    <span className={`creatif-badge ${BADGES[b].ton}`}>{BADGES[b].nom}</span>
                  </td>
                  <td>{BADGES[b].regle}</td>
                  <td>{BADGES[b].faire}</td>
                  <td className="num">{toutes.filter((p) => p.badge === b).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Remarque>« Écart sûr » : l’écart avec la moyenne de l’ad set ne peut presque pas venir du hasard, vu le nombre de résultats.</Remarque>
      </section>

      <section className="bloc pile">
        <h2>Comparaisons tirées de ton nommage</h2>
        <p className="sous" style={{ margin: 0 }}>Règle : CONCEPT - PERSONNE. Sur toute la campagne : deux concepts ne se comparent vraiment que dans un même ad set.</p>
        <div className="ligne" style={{ gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          {[
            ['Par concept', concepts],
            ['Par personne', personnes],
          ].map(([titre, lignes]) => (
            <div key={titre as string} className="tableau" style={{ flex: '1 1 420px' }}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">{titre as string}</th>
                    <th scope="col" className="num">Pubs</th>
                    <th scope="col" className="num">Ad sets</th>
                    <th scope="col" className="num">Dépensé</th>
                    <th scope="col" className="num">{unite}</th>
                    <th scope="col" className="num">Coût</th>
                  </tr>
                </thead>
                <tbody>
                  {(lignes as ReturnType<typeof comparerParNom>).map((l) => (
                    <tr key={l.nom}>
                      <td className="fort">{l.nom}</td>
                      <td className="num">{l.pubs}</td>
                      <td className="num">{l.adsets}</td>
                      <td className="num">{enDollars(l.dollars)}</td>
                      <td className="num">{nombre(l.resultats)}</td>
                      <td className="num">{l.cout ? enDollars(l.cout) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </section>

      {retenues.length > 0 && (
        <section className="bloc pile">
          <h2>Rétention des vidéos</h2>
          <p className="sous" style={{ margin: 0 }}>Sur 100 lectures, combien arrivent à 25 %, 50 %, 75 %, 95 % et à la fin.</p>
          <div className="tableau">
            <table>
              <thead>
                <tr>
                  <th scope="col">Vidéo</th>
                  {['25 %', '50 %', '75 %', '95 %', 'Fin'].map((x) => (
                    <th key={x} scope="col" className="num">
                      {x}
                    </th>
                  ))}
                  <th scope="col">Courbe</th>
                </tr>
              </thead>
              <tbody>
                {retenues.map((p) => (
                  <tr key={p.id}>
                    <td className="fort" style={{ overflowWrap: 'anywhere' }}>{p.nom}</td>
                    {p.retention!.map((x, i) => (
                      <td key={i} className="num">
                        {(x * 100).toFixed(1).replace('.', ',')}
                      </td>
                    ))}
                    <td>
                      <svg width="120" height="34" viewBox="0 0 120 34" role="img" aria-label={`Rétention de ${p.nom}`}>
                        <polyline fill="none" stroke="var(--rubis)" strokeWidth="2" points={[1, ...p.retention!].map((x, i) => `${i * 24},${32 - Math.min(1, x / Math.max(p.retention![0], 0.0001)) * 30}`).join(' ')} />
                      </svg>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Remarque>La courbe part des lectures arrivées à 25 % : elle montre où la vidéo perd son public.</Remarque>
        </section>
      )}
    </>
  )
}
