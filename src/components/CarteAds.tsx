'use client'

import type { GeoPermissibleObjects } from 'd3-geo'
import type { Feature, FeatureCollection, Geometry, Polygon } from 'geojson'
import { useEffect, useRef, useState } from 'react'
import type { GeometryCollection, Topology } from 'topojson-specification'
import type { Carte, LigneCarte, Regle } from '@/lib/carte'
import { Pastille } from './pastilles'
import { Icone } from './ui'

// La carte animée de la page Ads (maquette validée le 21/12/2026, elle remplace « Répartition du budget ») : la planète tourne
// jusqu'à l'Algérie, zoome sur les wilayas touchées, dessine les zones ciblées, puis les points apparaissent. Quatre onglets :
// Wilayas, Âge et genre, Emplacements, Heures ; chacun montre le ciblage, puis le résultat. Les fonds (public/carte) et la
// bibliothèque de géographie ne se chargent qu'une fois la page affichée.

type Onglet = 'wilayas' | 'public' | 'emplacements' | 'heures'
const ONGLETS: [Onglet, string][] = [
  ['wilayas', 'Wilayas'],
  ['public', 'Âge et genre'],
  ['emplacements', 'Emplacements'],
  ['heures', 'Heures'],
]
type Etat = { onglet: Onglet; vise: number | null; zoneVisee: number | null; zoneChoisie: number | null; heureFixee: number | null }
type Moteur = { cadrer: (zone: number | null) => void; rejouer: () => void; relancerHeures: () => void }

export function CarteAds({ carte }: { carte: Carte }) {
  const onglets = ONGLETS.filter(([o]) => (o === 'wilayas' ? Boolean(carte.wilayas || carte.zones.length) : Boolean(carte[o])))
  const [onglet, setOnglet] = useState<Onglet>(onglets[0]?.[0] ?? 'wilayas')
  const [zoneChoisie, setZoneChoisie] = useState<number | null>(null)
  const [vise, setVise] = useState<number | null>(null)
  const [heure, setHeure] = useState(-1)
  const [panne, setPanne] = useState(false)
  const [pret, setPret] = useState(false)
  const globe = useRef<HTMLDivElement>(null)
  const toile = useRef<HTMLCanvasElement>(null)
  const etat = useRef<Etat>({ onglet: onglets[0]?.[0] ?? 'wilayas', vise: null, zoneVisee: null, zoneChoisie: null, heureFixee: null })
  const moteur = useRef<Moteur | null>(null)
  // La carte ne repart de zéro que si ses données changent : un nouvel affichage de la page (filtres, colonnes) la laisse.
  const cle = JSON.stringify(carte)

  useEffect(() => {
    const donnees = JSON.parse(cle) as Carte
    const div = globe.current
    const canvas = toile.current
    if (!div || !canvas) return
    let fini = false
    let arreter = () => {}
    const charger = (f: string) =>
      fetch(`/carte/${f}`).then((r) => {
        if (!r.ok) throw new Error(f)
        return r.json()
      })
    Promise.all([import('d3-geo'), import('topojson-client'), charger('monde.json'), charger('detail.json'), charger('wilayas.json')])
      .then(([d3, topo, monde, detail, wilayas]) => {
        if (fini) return
        const m = demarrer({ canvas, div, carte: donnees, d3, topo, monde, detail, wilayas, etat, montrerHeure: setHeure })
        moteur.current = m.moteur
        arreter = m.arreter
        setPret(true)
      })
      .catch(() => {
        if (!fini) setPanne(true)
      })
    return () => {
      fini = true
      arreter()
      moteur.current = null
    }
  }, [cle])

  const choisirOnglet = (o: Onglet) => {
    if (o === onglet) return
    etat.current.onglet = o
    etat.current.vise = null
    etat.current.zoneVisee = null
    etat.current.heureFixee = null
    setVise(null)
    setOnglet(o)
    if (o === 'heures') moteur.current?.relancerHeures()
    if (o !== 'wilayas' && zoneChoisie !== null) {
      etat.current.zoneChoisie = null
      setZoneChoisie(null)
      moteur.current?.cadrer(null)
    }
  }
  const choisirZone = (i: number) => {
    const z = zoneChoisie === i ? null : i
    etat.current.zoneChoisie = z
    setZoneChoisie(z)
    moteur.current?.cadrer(z)
  }
  const viser = (i: number | null) => {
    etat.current.vise = i
    setVise(i)
  }
  const rejouer = () => {
    etat.current.zoneChoisie = null
    setZoneChoisie(null)
    moteur.current?.rejouer()
  }

  const panneau = {
    wilayas: carte.wilayas || carte.zones.length ? (
      <>
        {carte.zones.length > 0 && (
          <div className="carte-bloc">
            <div className="carte-titre">Zones ciblées</div>
            <ul className="carte-zones">
              {carte.zones.map((z, i) => (
                <li key={`${z.nom}-${i}`}>
                  <button
                    type="button"
                    className="carte-zone"
                    aria-pressed={zoneChoisie === i}
                    onClick={() => choisirZone(i)}
                    onMouseEnter={() => (etat.current.zoneVisee = i)}
                    onMouseLeave={() => (etat.current.zoneVisee = null)}
                    onFocus={() => (etat.current.zoneVisee = i)}
                    onBlur={() => (etat.current.zoneVisee = null)}
                  >
                    <Forme forme={z.forme} />
                    <span className="carte-nom">
                      {z.nom}
                      <span className="petit">{z.detail}</span>
                    </span>
                    <Icone nom="recherche" taille={16} />
                  </button>
                </li>
              ))}
            </ul>
            {carte.qui && <p className="petit carte-note">{carte.qui}</p>}
          </div>
        )}
        {carte.wilayas && <Legende titre={carte.wilayas.titre} lignes={carte.wilayas.lignes} vise={vise} viser={viser} />}
      </>
    ) : null,
    public: carte.public ? (
      <>
        {carte.public.regles.length > 0 && <Regles regles={carte.public.regles} />}
        {carte.public.lignes.length > 0 && <Legende titre={carte.public.titre} lignes={carte.public.lignes} vise={vise} viser={viser} />}
      </>
    ) : null,
    emplacements: carte.emplacements ? (
      <>
        {carte.emplacements.regles.length > 0 && <Regles regles={carte.emplacements.regles} />}
        <Legende titre={carte.emplacements.titre} lignes={carte.emplacements.lignes} vise={vise} viser={viser} />
      </>
    ) : null,
    heures: carte.heures ? (
      <>
        {carte.heures.regles.length > 0 && <Regles regles={carte.heures.regles} />}
        <Heures titre={carte.heures.titre} parts={carte.heures.parts} creneau={carte.heures.creneau} heure={heure} fixer={(h) => (etat.current.heureFixee = h)} />
      </>
    ) : null,
  }

  return (
    <section className="bloc carte-ads" aria-labelledby="carte-ads-titre">
      <div className="carte-tete">
        <h2 id="carte-ads-titre">Où vos publicités ont touché</h2>
        <Pastille genre="discret" icone="calendrier">
          {carte.budget}
        </Pastille>
        <div className="carte-outils">
          {onglets.length > 1 && (
            <div className="onglets controle sv-onglets" role="tablist" aria-label="Ciblage et résultats">
              {onglets.map(([o, nom]) => (
                <button key={o} type="button" role="tab" aria-selected={onglet === o} aria-controls="carte-ads-panneau" onClick={() => choisirOnglet(o)}>
                  {nom}
                </button>
              ))}
            </div>
          )}
          <button type="button" className="btn controle" onClick={rejouer} disabled={!pret}>
            <Icone nom="cycle" taille={16} />
            Rejouer
          </button>
        </div>
      </div>
      <div className="carte-corps">
        <div className="carte-globe" ref={globe} role="img" aria-label={resumeCarte(carte)}>
          <canvas ref={toile} />
          {!pret && <p className="carte-attente">{panne ? 'La carte n’a pas pu se charger.' : 'Chargement de la carte…'}</p>}
        </div>
        <div className="carte-cote">
          <div className="carte-chiffres">
            {carte.tuiles.map((t) => (
              <div key={t.l} className="carte-chiffre">
                <div className="v">{t.v}</div>
                <div className="l">{t.l}</div>
              </div>
            ))}
          </div>
          <div className="carte-panneau" id="carte-ads-panneau" role="tabpanel">
            {panneau[onglet]}
          </div>
        </div>
      </div>
    </section>
  )
}

function resumeCarte(c: Carte) {
  const w = c.wilayas?.lignes.filter((l) => l.nom !== 'Autres').map((l) => `${l.nom} ${l.part} %`) ?? []
  const z = c.zones.map((x) => x.nom)
  return [w.length ? `Wilayas touchées : ${w.join(', ')}.` : '', z.length ? `Zones ciblées : ${z.join(', ')}.` : ''].filter(Boolean).join(' ') || 'Carte de vos publicités.'
}

function Forme({ forme }: { forme: Carte['zones'][number]['forme'] }) {
  if (forme === 'cercle')
    return (
      <svg viewBox="0 0 20 20" className="carte-forme" aria-hidden="true">
        <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 2.4" />
        <circle cx="10" cy="10" r="1.7" fill="currentColor" />
      </svg>
    )
  if (forme === 'wilaya')
    return (
      <svg viewBox="0 0 20 20" className="carte-forme" aria-hidden="true">
        <path d="M4 6.8 9 3.6l6.4 2 1.2 6-4.2 4.8-6.2-1.4L3 11z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    )
  if (forme === 'deux')
    return (
      <svg viewBox="0 0 20 20" className="carte-forme" aria-hidden="true">
        <path d="M2 8.5 5.5 6l4 1.4.6 4.6-3 3.2-4.3-1.2z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M11.5 4.8 15 3.6l3 2.2-.4 4.4-3.4 1.6-2.9-2.3z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    )
  return (
    <svg viewBox="0 0 20 20" className="carte-forme" aria-hidden="true">
      <path d="M3.5 5.5 8 3.2l3.6 1.2 4.2-.8.8 5.6-2.6 7.4-5.6 1.4-4.6-6z" fill="rgba(211,64,72,.12)" stroke="#d34048" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  )
}

function Regles({ regles }: { regles: Regle[] }) {
  return (
    <div className="carte-bloc">
      <div className="carte-titre">Ciblage</div>
      <dl className="carte-regles">
        {regles.map(([cle, valeur, detail]) => (
          <div key={cle}>
            <dt>{cle}</dt>
            <dd>
              {valeur}
              {detail && <span className="petit">{detail}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Legende({ titre, lignes, vise, viser }: { titre: string; lignes: LigneCarte[]; vise: number | null; viser: (i: number | null) => void }) {
  return (
    <div className="carte-bloc">
      <div className="carte-titre">{titre}</div>
      <ul className="carte-legende">
        {lignes.map((l, i) => (
          <li key={l.nom} className={vise === i ? 'vise' : undefined} onMouseEnter={() => viser(i)} onMouseLeave={() => viser(null)}>
            <span className="carte-point" style={{ background: l.couleur }} />
            <span className="carte-nom">
              {l.nom}
              {l.detail && <span className="petit">{l.detail}</span>}
            </span>
            <span className="carte-pct">{l.part} %</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const virgule = (n: number) => String(n).replace('.', ',')
function Heures({ titre, parts, creneau, heure, fixer }: { titre: string; parts: number[]; creneau: string; heure: number; fixer: (h: number | null) => void }) {
  const max = Math.max(...parts, 1)
  return (
    <div className="carte-bloc">
      <div className="carte-titre">{titre}</div>
      <div className="carte-heures">
        <p className="carte-pic">{creneau}</p>
        <svg viewBox="0 0 240 84" role="img" aria-label={`${titre}, de 0 h à 23 h. ${creneau}.`}>
          {parts.map((p, h) => {
            const haut = Math.max(2, (p / max) * 80)
            return <rect key={h} x={h * 10 + 1.5} width={7} y={84 - haut} height={haut} rx={2} className={h === heure ? 'actif' : undefined} onMouseEnter={() => fixer(h)} onMouseLeave={() => fixer(null)} />
          })}
        </svg>
        <div className="carte-graduation">
          {['0 h', '6 h', '12 h', '18 h', '23 h'].map((g) => (
            <span key={g}>{g}</span>
          ))}
        </div>
        <div className="carte-info">
          {heure >= 0 && (
            <>
              <b>{heure} h</b> : {virgule(parts[heure])} % des {titre.replace(/^Quand les (.+) arrivent$/, '$1')}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ---------- Le dessin ----------

type D3 = typeof import('d3-geo')
type Topo = typeof import('topojson-client')
type Point = { lon: number; lat: number; w: number; a: number; e: number; h: number; delai: number; taille: number; phase: number }
type Lu = { c: number[]; a: number; k: number }

function demarrer(o: {
  canvas: HTMLCanvasElement
  div: HTMLDivElement
  carte: Carte
  d3: D3
  topo: Topo
  monde: Topology
  detail: { algerie: FeatureCollection; voisins: FeatureCollection }
  wilayas: Topology
  etat: { current: Etat }
  montrerHeure: (h: number) => void
}): { moteur: Moteur; arreter: () => void } {
  const { canvas, div, carte, d3, topo, etat } = o
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  const calme = window.matchMedia('(prefers-reduced-motion: reduce)')

  // La géographie.
  const objetsMonde = o.monde.objects as { land: GeometryCollection; countries: GeometryCollection }
  const terres = topo.feature(o.monde, objetsMonde.land)
  const frontieres = topo.mesh(o.monde, objetsMonde.countries, (a, b) => a !== b)
  const paysMonde = (topo.feature(o.monde, objetsMonde.countries) as FeatureCollection).features
  const algerie = o.detail.algerie.features[0]
  const voisins = o.detail.voisins
  const objetsW = o.wilayas.objects as { wilayas: GeometryCollection }
  const fWilayas = (topo.feature(o.wilayas, objetsW.wilayas) as FeatureCollection).features
  const limites = topo.mesh(o.wilayas, objetsW.wilayas, (a, b) => a !== b)
  const wilaya = (nom: string) => fWilayas.find((f) => (f.properties as { nom?: string } | null)?.nom === nom)
  const graticule = d3.geoGraticule10()
  const proj = d3.geoOrthographic().clipAngle(90).precision(0.35)
  const chemin = d3.geoPath(proj, ctx)
  const enCollection = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features })
  const enFeature = (g: Geometry): Feature => ({ type: 'Feature', properties: {}, geometry: g })

  // Les zones ciblées : leurs formes (pays, wilayas, cercles) et leur ordre de dessin (les plus grandes d'abord).
  const zones = carte.zones.map((z) => {
    const formes: Feature[] = []
    if (z.algerie) formes.push(algerie)
    for (const id of z.pays) {
      const f = paysMonde.find((x) => String(x.id) === id)
      if (f) formes.push(f)
    }
    for (const w of z.wilayas) {
      const f = wilaya(w)
      if (f) formes.push(f)
    }
    const cercles: Polygon[] = z.cercles.map((c) => d3.geoCircle().center(c.centre).radius(c.km / 111.195).precision(2)())
    return { z, formes, cercles, tout: enCollection([...formes, ...cercles.map(enFeature)]) }
  })
  const ordreZones = zones.map((_, i) => i).sort((a, b) => ({ pays: 0, deux: 1, wilaya: 2, cercle: 3 })[zones[a].z.forme] - ({ pays: 0, deux: 1, wilaya: 2, cercle: 3 })[zones[b].z.forme])
  const cerclesTous = zones.flatMap((z) => z.cercles)

  // Les points : dans les wilayas, au prorata de leur part, serrés autour du cercle ciblé ou du chef-lieu (tirage fixe).
  let graine = 7
  const hasard = () => {
    graine = (graine + 0x6d2b79f5) | 0
    let t = Math.imul(graine ^ (graine >>> 15), 1 | graine)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const gauss = () => Math.sqrt(-2 * Math.log(1 - hasard())) * Math.cos(2 * Math.PI * hasard())
  const TOTAL = 420
  const points: Point[] = []
  const ancres: { lon: number; lat: number }[] = []
  ;(carte.wilayas?.points ?? []).forEach((pw, iw) => {
    const forme = wilaya(pw.wilaya)
    if (!forme) return ancres.push({ lon: NaN, lat: NaN })
    const n = Math.max(3, Math.round(TOTAL * pw.poids))
    const [[o0, s0], [e0, n0]] = d3.geoBounds(forme)
    // Un cercle ciblé qui couvre une partie de la wilaya : les points y restent.
    let dedans = 0
    const cercles: Polygon[] = []
    for (const c of cerclesTous) {
      let k = 0
      for (let t = 0; t < 160; t++) {
        const p: [number, number] = [o0 + hasard() * (e0 - o0), s0 + hasard() * (n0 - s0)]
        if (d3.geoContains(forme, p) && d3.geoContains(c, p)) k += 1
      }
      if (k >= 4) cercles.push(c)
      dedans += k
    }
    const centre = cercles.length ? d3.geoCentroid(cercles[0]) : (pw.chefLieu ?? d3.geoCentroid(forme))
    const sigma = cercles.length && dedans ? 0.22 : Math.max(0.05, Math.min(0.4, (Math.max(e0 - o0, n0 - s0) || 0.5) / 4))
    let faits = 0
    let essais = 0
    let somLon = 0
    let somLat = 0
    while (faits < n && essais < 40000) {
      essais += 1
      const large = essais > 20000
      const lon = large ? o0 + hasard() * (e0 - o0) : centre[0] + (gauss() * sigma) / Math.cos((centre[1] * Math.PI) / 180)
      const lat = large ? s0 + hasard() * (n0 - s0) : centre[1] + gauss() * sigma
      const p: [number, number] = [lon, lat]
      if (!d3.geoContains(forme, p) || !d3.geoContains(algerie, p)) continue
      if (cercles.length && !large && !cercles.some((c) => d3.geoContains(c, p))) continue
      points.push({ lon, lat, w: iw, a: 0, e: 0, h: 0, delai: hasard(), taille: 0.75 + hasard() * 0.55, phase: hasard() * Math.PI * 2 })
      somLon += lon
      somLat += lat
      faits += 1
    }
    ancres.push(faits ? { lon: somLon / faits, lat: somLat / faits } : { lon: NaN, lat: NaN })
  })
  // L'âge et le genre, les emplacements et les heures ne sont pas connus par wilaya : répartis sur tous les points.
  const repartir = (parts: number[], cle: 'a' | 'e' | 'h') => {
    const ordre = points.map((_, i) => i).sort(() => hasard() - 0.5)
    const somme = parts.reduce((s, p) => s + p, 0) || 1
    let cumul = 0
    parts.forEach((p, i) => {
      const n = Math.round((points.length * p) / somme)
      for (let k = cumul; k < Math.min(points.length, cumul + n); k++) points[ordre[k]][cle] = i
      cumul += n
    })
    for (let k = cumul; k < points.length; k++) points[ordre[k]][cle] = Math.max(0, parts.length - 1)
  }
  repartir((carte.public?.lignes ?? []).map((l) => l.part), 'a')
  repartir((carte.emplacements?.lignes ?? []).map((l) => l.part), 'e')
  repartir(carte.heures?.parts ?? [], 'h')

  const rgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
  const couleursW = (carte.wilayas?.points ?? []).map((p) => rgb(p.couleur))
  const couleursA = (carte.public?.lignes ?? []).map((l) => rgb(l.couleur))
  const couleursE = (carte.emplacements?.lignes ?? []).map((l) => rgb(l.couleur))
  const legendeW = (carte.wilayas?.points ?? []).map((p) => p.legende)
  const ALLUME = rgb('#f5bd45')
  const ETEINT = rgb('#55648a')
  const GRIS = rgb('#7a8499')
  const pic = (carte.heures?.parts ?? []).reduce((m, p, i, l) => (p > l[m] ? i : m), 0)
  let debutHeures = performance.now() + 7100
  const heureCourante = (now: number) => {
    if (etat.current.heureFixee !== null) return etat.current.heureFixee + 0.5
    if (calme.matches) return pic + 0.5
    return ((Math.max(0, now - debutHeures) / 560) % 24 + 24) % 24
  }
  const etatPoint = (p: Point, m: Onglet, now: number): Lu => {
    if (m === 'wilayas') return { c: couleursW[p.w] ?? GRIS, a: 1, k: 1 }
    if (m === 'public') return { c: couleursA[p.a] ?? GRIS, a: 1, k: 1 }
    if (m === 'emplacements') return { c: couleursE[p.e] ?? GRIS, a: 1, k: 1 }
    const d = (heureCourante(now) - p.h + 24) % 24
    const i = d < 1 ? 1 : Math.max(0, 1 - (d - 1) / 3)
    return { c: ETEINT.map((v, j) => v + (ALLUME[j] - v) * i), a: 0.35 + 0.65 * i, k: 1 + (d < 0.35 ? 0.7 * Math.sin((d / 0.35) * Math.PI) : 0) }
  }
  const categorie = (p: Point, m: Onglet) => (m === 'wilayas' ? legendeW[p.w] : m === 'public' ? p.a : m === 'emplacements' ? p.e : null)

  // Le temps et la caméra.
  const DEPART: [number, number] = [-38, 18]
  const T_TOUR = [900, 3300]
  const T_ZOOM = [2700, 5300]
  const T_ZONES = [5000, 6200]
  const T_POINTS = [5200, 7100]
  const T_NOMS = 6800
  let debut = performance.now()
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
  const avance = (t: number, [a, b]: number[]) => Math.min(1, Math.max(0, (t - a) / (b - a)))
  let largeur = 0
  let hauteur = 0
  const echelleGlobe = () => Math.min(largeur, hauteur) * 0.43

  // Cadrer une forme : son centre, et l'échelle qui la fait tenir dans la carte avec une marge.
  const cadrage = (objet: GeoPermissibleObjects, marge: number) => {
    const [[ouest, sud], [est, nord]] = d3.geoBounds(objet)
    const centre: [number, number] = [(ouest + est) / 2, (sud + nord) / 2]
    const p = d3.geoOrthographic().clipAngle(90).rotate([-centre[0], -centre[1]]).fitExtent([[marge, marge], [Math.max(marge + 1, largeur - marge), Math.max(marge + 1, hauteur - marge)]], objet)
    return { centre, s: Math.min(60000, p.scale()) }
  }
  // L'arrivée : les wilayas touchées et les cercles ciblés, au milieu de la carte ; à défaut, les zones ; à défaut, l'Algérie.
  const arrivee = () => {
    const formes: Feature[] = []
    if (points.length) formes.push(enFeature({ type: 'MultiPoint', coordinates: points.map((p) => [p.lon, p.lat]) }))
    for (const c of cerclesTous) formes.push(enFeature(c))
    if (!formes.length) for (const z of zones) if (z.z.forme !== 'pays') formes.push(...z.formes, ...z.cercles.map(enFeature))
    const objet = formes.length ? enCollection(formes) : algerie
    return cadrage(objet, Math.min(largeur, hauteur) * 0.18)
  }
  type Vue = { centre: [number, number]; s: number }
  let camera: { de: Vue; vers: Vue; zone: number | null; t0: number } | null = null
  let vue: Vue = { centre: DEPART, s: 1 }
  let cible = { centre: DEPART, s: 1 }
  const cibleDe = (iz: number | null) => (iz === null || !zones[iz] || !zones[iz].tout.features.length ? cible : cadrage(zones[iz].tout, zones[iz].z.forme === 'pays' ? 26 : 54))
  const vueCourante = (now: number, t: number): Vue => {
    const tour = ease(avance(t, T_TOUR))
    const zoom = ease(avance(t, T_ZOOM))
    const s0 = echelleGlobe()
    const intro = { centre: d3.geoInterpolate(DEPART, cible.centre)(tour) as [number, number], s: s0 * Math.pow(cible.s / s0, zoom) }
    if (!camera) return intro
    const p = calme.matches ? 1 : ease(Math.min(1, (now - camera.t0) / 1300))
    return { centre: d3.geoInterpolate(camera.de.centre, camera.vers.centre)(p) as [number, number], s: camera.de.s * Math.pow(camera.vers.s / camera.de.s, p) }
  }

  const dimensionner = () => {
    const r = div.getBoundingClientRect()
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    largeur = r.width
    hauteur = r.height
    canvas.width = Math.round(largeur * dpr)
    canvas.height = Math.round(hauteur * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    cible = arrivee()
    if (camera) camera.vers = cibleDe(camera.zone)
  }
  const observe = new ResizeObserver(dimensionner)
  observe.observe(div)
  dimensionner()

  let ancien: Onglet = etat.current.onglet
  let bascule = { de: ancien, t0: -1 }
  let heureAffichee = -1
  let image = 0
  const police = (poids: number, taille: number) => `${poids} ${taille}px -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, system-ui, sans-serif`

  // Une étiquette sombre (ou blanche pour une zone), centrée sur x ; null si elle n'a pas la place.
  const etiquette = (texte: string, x: number, y: number, fort: boolean, zone = false) => {
    ctx.font = police(fort ? 700 : 600, 13)
    const l = ctx.measureText(texte).width + 16
    const h = 24
    const gx = Math.max(6, Math.min(largeur - l - 6, x - l / 2))
    const gy = Math.max(6, Math.min(hauteur - h - 6, y - h / 2))
    ctx.fillStyle = zone ? 'rgba(255, 255, 255, 0.94)' : 'rgba(8, 12, 22, 0.72)'
    ctx.beginPath()
    ctx.roundRect(gx, gy, l, h, 12)
    ctx.fill()
    ctx.fillStyle = zone ? '#111827' : '#ffffff'
    ctx.textBaseline = 'middle'
    ctx.fillText(texte, gx + 8, gy + h / 2 + 0.5)
    return { x: gx, y: gy, l, h }
  }

  const dessiner = (now: number) => {
    const e = etat.current
    if (e.onglet !== ancien) {
      bascule = { de: ancien, t0: now }
      ancien = e.onglet
    }
    const t = calme.matches ? 1e9 : now - debut
    vue = vueCourante(now, t)
    const s0 = echelleGlobe()
    const s = vue.s
    proj.rotate([-vue.centre[0], -vue.centre[1]]).scale(s).translate([largeur / 2, hauteur / 2])
    ctx.clearRect(0, 0, largeur, hauteur)

    // L'atmosphère, puis la mer.
    if (s < Math.max(largeur, hauteur) * 1.5) {
      const halo = ctx.createRadialGradient(largeur / 2, hauteur / 2, s * 0.92, largeur / 2, hauteur / 2, s * 1.18)
      halo.addColorStop(0, 'rgba(90, 150, 255, 0.28)')
      halo.addColorStop(1, 'rgba(90, 150, 255, 0)')
      ctx.fillStyle = halo
      ctx.beginPath()
      ctx.arc(largeur / 2, hauteur / 2, s * 1.18, 0, Math.PI * 2)
      ctx.fill()
    }
    const mer = ctx.createRadialGradient(largeur / 2 - s * 0.35, hauteur / 2 - s * 0.4, s * 0.1, largeur / 2, hauteur / 2, s)
    mer.addColorStop(0, '#1d3561')
    mer.addColorStop(1, '#0e1a33')
    ctx.beginPath()
    chemin({ type: 'Sphere' })
    ctx.fillStyle = mer
    ctx.fill()
    const zoomRel = Math.min(1, Math.max(0, Math.log(s / s0) / Math.log(4)))
    ctx.beginPath()
    chemin(graticule)
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.08 * (1 - zoomRel)})`
    ctx.lineWidth = 0.6
    ctx.stroke()
    // Les terres : le monde de loin, puis les voisins et l'Algérie en détail en approchant.
    const k = Math.min(1, Math.max(0, (s / s0 - 4) / 5))
    if (k < 1) {
      ctx.globalAlpha = 1 - k
      ctx.beginPath()
      chemin(terres)
      ctx.fillStyle = '#25324f'
      ctx.fill()
      ctx.beginPath()
      chemin(frontieres)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)'
      ctx.lineWidth = 0.6
      ctx.stroke()
    }
    if (k > 0) {
      ctx.globalAlpha = Math.min(1, k * 3)
      ctx.beginPath()
      chemin(voisins)
      ctx.fillStyle = '#25324f'
      ctx.fill()
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
      ctx.lineWidth = 0.6
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.beginPath()
    chemin(algerie)
    ctx.fillStyle = '#2f3d61'
    ctx.fill()
    if (k > 0.2) {
      ctx.beginPath()
      chemin(limites)
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.09 * Math.min(1, (k - 0.2) * 2)})`
      ctx.lineWidth = 0.7
      ctx.stroke()
    }

    // Les zones ciblées : présentes partout, appuyées dans l'onglet Wilayas, éclairées au survol ou au choix.
    const montre = calme.matches ? 1 : avance(t, T_ZONES)
    const base = e.onglet === 'wilayas' ? 0.5 : 0.22
    const fort = (iz: number) => (e.zoneVisee === iz || e.zoneChoisie === iz ? 1 : e.zoneVisee === null && e.zoneChoisie === null ? base : base * 0.55)
    let paysEclaire = false
    if (montre > 0) {
      for (const iz of ordreZones) {
        const z = zones[iz]
        const f = fort(iz) * montre
        const eclaire = f > base
        for (const forme of z.formes) {
          if (forme === algerie) {
            paysEclaire = paysEclaire || eclaire
            if (eclaire) {
              ctx.beginPath()
              chemin(algerie)
              ctx.fillStyle = 'rgba(255, 255, 255, 0.035)'
              ctx.fill()
            }
            continue
          }
          const enAlgerie = fWilayas.includes(forme)
          ctx.save()
          if (enAlgerie) {
            ctx.beginPath()
            chemin(algerie)
            ctx.clip()
          }
          ctx.beginPath()
          chemin(forme)
          if (eclaire) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.07)'
            ctx.fill()
          }
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.85 * f})`
          ctx.lineWidth = eclaire ? 1.8 : 1.2
          ctx.stroke()
          ctx.restore()
        }
        for (const c of z.cercles) {
          ctx.beginPath()
          chemin(c)
          if (eclaire) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.06)'
            ctx.fill()
          }
          ctx.setLineDash([6, 5])
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.9 * f})`
          ctx.lineWidth = eclaire ? 1.8 : 1.3
          ctx.stroke()
          ctx.setLineDash([])
        }
      }
    }
    ctx.beginPath()
    chemin(algerie)
    ctx.strokeStyle = paysEclaire ? 'rgba(244, 120, 122, 1)' : 'rgba(228, 92, 95, 0.85)'
    ctx.lineWidth = paysEclaire ? 2.2 : k > 0.5 ? 1.4 : 0.9
    ctx.stroke()

    // Les points.
    const apparition = avance(t, T_POINTS)
    const fondu = bascule.t0 < 0 ? 1 : Math.min(1, (now - bascule.t0) / 650)
    const taille = Math.max(1.5, Math.min(3.4, s / 5200))
    for (const p of points) {
      const local = Math.min(1, Math.max(0, (apparition - p.delai * 0.7) / 0.3))
      if (local <= 0) continue
      if (d3.geoDistance([p.lon, p.lat], vue.centre) > Math.PI / 2 - 0.02) continue
      const xy = proj([p.lon, p.lat])
      if (!xy) continue
      const [x, y] = xy
      if (x < -10 || y < -10 || x > largeur + 10 || y > hauteur + 10) continue
      const pop = local < 1 ? 1 + 0.6 * Math.sin(local * Math.PI) : 1
      const scintille = 0.82 + 0.18 * Math.sin(t / 700 + p.phase)
      const avant = etatPoint(p, bascule.de, now)
      const apres = etatPoint(p, e.onglet, now)
      const c = avant.c.map((v, i) => Math.round(v + (apres.c[i] - v) * fondu))
      const facteur = avant.a + (apres.a - avant.a) * fondu
      const grossit = avant.k + (apres.k - avant.k) * fondu
      const vu = e.vise === null || e.vise === categorie(p, e.onglet)
      const alpha = local * scintille * facteur * (vu ? 1 : 0.12)
      const r = taille * p.taille * pop * grossit
      ctx.beginPath()
      ctx.arc(x, y, r * 2.6, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${0.12 * alpha})`
      ctx.fill()
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${0.95 * alpha})`
      ctx.fill()
    }

    // Le nom des wilayas (avec leur part dans l'onglet Wilayas), sans se chevaucher ; puis celui de la zone survolée ou choisie.
    const noms = calme.matches ? 1 : Math.min(1, Math.max(0, (t - T_NOMS) / 700))
    if (noms > 0 && carte.wilayas) {
      const poses: { x: number; y: number; l: number; h: number }[] = []
      const loin = s < 4500
      carte.wilayas.points.forEach((pw, iw) => {
        if (pw.legende >= 5 || (loin && iw > 0)) return
        const a = ancres[iw]
        if (!a || Number.isNaN(a.lon) || d3.geoDistance([a.lon, a.lat], vue.centre) > Math.PI / 2 - 0.05) return
        const xy = proj([a.lon, a.lat])
        if (!xy || xy[0] < 20 || xy[1] < 14 || xy[0] > largeur - 20 || xy[1] > hauteur - 14) return
        const ligne = carte.wilayas?.lignes[pw.legende]
        const texte = e.onglet === 'wilayas' && ligne ? `${pw.nom} ${ligne.part} %` : pw.nom
        ctx.font = police(e.onglet === 'wilayas' ? 700 : 600, 13)
        const l = ctx.measureText(texte).width + 16
        const essais: [number, number][] = [[0, -26], [0, 26], [-l / 2 - 18, 0], [l / 2 + 18, 0]]
        const place = essais.find(([dx, dy]) => {
          const r = { x: xy[0] + dx - l / 2, y: xy[1] + dy - 12, l, h: 24 }
          return !poses.some((q) => r.x < q.x + q.l + 4 && r.x + r.l + 4 > q.x && r.y < q.y + q.h + 4 && r.y + r.h + 4 > q.y)
        })
        if (!place) return
        const ternir = e.vise === null || (e.onglet === 'wilayas' && e.vise === pw.legende) ? 1 : 0.3
        ctx.globalAlpha = noms * ternir * (e.onglet === 'wilayas' ? 1 : 0.8)
        poses.push(etiquette(texte, xy[0] + place[0], xy[1] + place[1], e.onglet === 'wilayas'))
      })
      const iz = e.zoneVisee !== null ? e.zoneVisee : e.zoneChoisie
      if (iz !== null && zones[iz] && zones[iz].z.forme !== 'pays' && zones[iz].tout.features.length) {
        const b = d3.geoPath(proj).bounds(zones[iz].tout)
        ctx.globalAlpha = noms
        etiquette(zones[iz].z.nom, (b[0][0] + b[1][0]) / 2, b[0][1] - 16, true, true)
      }
      ctx.globalAlpha = 1
    }

    // L'heure, dans l'onglet Heures.
    if (e.onglet === 'heures' && carte.heures && apparition > 0) {
      const h = Math.floor(heureCourante(now)) % 24
      ctx.globalAlpha = Math.min(1, fondu * 1.2)
      ctx.fillStyle = 'rgba(8, 12, 22, 0.66)'
      ctx.beginPath()
      ctx.roundRect(16, 16, 150, 62, 14)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.textBaseline = 'alphabetic'
      ctx.font = police(800, 26)
      ctx.fillText(`${h} h`, 30, 49)
      ctx.font = police(600, 12.5)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)'
      ctx.fillText(`${virgule(carte.heures.parts[h] ?? 0)} % des ${carte.heures.titre.replace(/^Quand les (.+) arrivent$/, '$1')}`, 30, 67)
      ctx.globalAlpha = 1
      if (h !== heureAffichee) {
        heureAffichee = h
        o.montrerHeure(h)
      }
    }
    image = requestAnimationFrame(dessiner)
  }
  image = requestAnimationFrame(dessiner)

  return {
    moteur: {
      cadrer: (iz) => {
        camera = { de: { centre: vue.centre, s: vue.s }, vers: cibleDe(iz), zone: iz, t0: performance.now() }
      },
      rejouer: () => {
        camera = null
        debut = performance.now()
        debutHeures = debut + T_POINTS[1]
      },
      relancerHeures: () => {
        debutHeures = performance.now()
        heureAffichee = -1
      },
    },
    arreter: () => {
      cancelAnimationFrame(image)
      observe.disconnect()
    },
  }
}
