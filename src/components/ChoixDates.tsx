'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { dateFr } from '@/lib/calculs'
import { RACCOURCIS, periodeDe } from '@/lib/periodes'
import { Icone, classeBouton } from './ui'

const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const iso = (a: number, m: number, j: number) => `${a}-${String(m + 1).padStart(2, '0')}-${String(j).padStart(2, '0')}`
const COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const court = (d: string) => {
  const [a, m, j] = d.split('-').map(Number)
  return `${j} ${COURTS[m - 1]} ${a}`
}

type Props = {
  // La page et ses autres filtres (sans periode, du, au), pour construire l'adresse.
  chemin: string
  autres: string
  cle: string
  du: string | null
  au: string
  jour: string
  // Media buying (ligne 5, maquette validée le 15/12/2026) : « Comparer à la période d'avant ». Absent : l'écran ne compare pas.
  comparer?: boolean
  // Ce qui se lit sous la période quand elle est comparée : « comparé aux 2 – 8 déc. ».
  compare?: string
  // Un écran qui s'ouvre sur une période (« Cette année ») quand l'adresse n'en porte pas : « Maximum » s'y écrit periode=max.
  defaut?: boolean
}

// Choix des dates (maquette validée le 15/12/2026) : raccourcis à gauche, deux mois à droite, tout en rond.
export function ChoixDates({ chemin, autres, cle, du, au, jour, comparer, compare, defaut }: Props) {
  const router = useRouter()
  const [ouvert, setOuvert] = useState(false)
  const actuelle = periodeDe(cle, cle === 'dates' ? (du ?? undefined) : undefined, cle === 'dates' ? au : undefined, jour)
  const [choix, setChoix] = useState(cle)
  const [debut, setDebut] = useState<string | null>(du)
  const [fin, setFin] = useState<string | null>(au)
  const [avecAvant, setAvecAvant] = useState(!!comparer)
  // Le mois de droite ; celui de gauche est le précédent.
  const [vue, setVue] = useState(() => {
    const [a, m] = au.split('-').map(Number)
    return { a, m: m - 1 }
  })
  const boite = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ouvert) return
    const fermer = (e: MouseEvent) => boite.current && !boite.current.contains(e.target as Node) && setOuvert(false)
    const echap = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(false)
    document.addEventListener('mousedown', fermer)
    document.addEventListener('keydown', echap)
    return () => {
      document.removeEventListener('mousedown', fermer)
      document.removeEventListener('keydown', echap)
    }
  }, [ouvert])

  const raccourci = (c: string) => {
    const p = periodeDe(c, undefined, undefined, jour)
    setChoix(c)
    setDebut(p.depuis)
    setFin(p.jusqua)
  }
  const cliquer = (d: string) => {
    setChoix('dates')
    if (!debut || (debut && fin) || d < debut) {
      setDebut(d)
      setFin(null)
    } else setFin(d)
  }
  const appliquer = () => {
    const p = new URLSearchParams(autres)
    p.delete('periode')
    p.delete('du')
    p.delete('au')
    p.delete('comparer')
    if (choix === 'dates' && debut) {
      p.set('du', debut)
      p.set('au', fin ?? debut)
    } else if (choix) p.set('periode', choix)
    else if (defaut) p.set('periode', 'max')
    // « Depuis le début » n'a pas de période d'avant.
    if (comparer !== undefined && avecAvant && (choix === 'dates' ? !!debut : !!choix)) p.set('comparer', '1')
    const s = p.toString()
    setOuvert(false)
    router.push(s ? `${chemin}?${s}` : chemin, { scroll: false })
  }

  const mois = (a: number, m: number) => {
    const premier = (new Date(Date.UTC(a, m, 1)).getUTCDay() + 6) % 7
    const nb = new Date(Date.UTC(a, m + 1, 0)).getUTCDate()
    const cases = [...Array(premier).fill(null), ...Array.from({ length: nb }, (_, i) => i + 1)]
    return (
      <div className="cd-mois">
        <div className="cd-titre">
          {MOIS[m]} {a}
        </div>
        <div className="cd-grille cd-jours">
          {JOURS.map((j) => (
            <span key={j}>{j}</span>
          ))}
        </div>
        <div className="cd-grille">
          {cases.map((j, i) => {
            if (!j) return <span key={i} />
            const d = iso(a, m, j)
            const bout = d === debut || d === fin
            const dans = debut && fin && d > debut && d < fin
            return (
              <span key={i} className="cd-case">
                <button type="button" className={bout ? 'cd-bout' : dans ? 'cd-dans' : ''} disabled={d > jour} onClick={() => cliquer(d)} aria-pressed={bout || !!dans}>
                  {j}
                </button>
              </span>
            )
          })}
        </div>
      </div>
    )
  }
  const gauche = vue.m === 0 ? { a: vue.a - 1, m: 11 } : { a: vue.a, m: vue.m - 1 }
  const decaler = (n: number) => setVue((v) => {
    const t = v.a * 12 + v.m + n
    return { a: Math.floor(t / 12), m: t % 12 }
  })

  return (
    <div className="cd" ref={boite}>
      <button type="button" className="cd-bouton" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
        <Icone nom="calendrier" taille={16} />
        <span className="fort">{actuelle.label}</span>
        <span className="sous">
          {actuelle.depuis ? `${court(actuelle.depuis)} – ${court(actuelle.jusqua)}` : `jusqu’au ${court(actuelle.jusqua)}`}
          {compare ? ` · ${compare}` : ''}
        </span>
      </button>
      {ouvert && (
        <div className="cd-panneau verre" role="dialog" aria-label="Choisir les dates">
          <div className="cd-raccourcis">
            {RACCOURCIS.map((g, i) => (
              <div key={i} className="pile" style={{ gap: 2 }}>
                {i > 0 && <div className="trait" />}
                {g.groupe && <span className="fort cd-groupe">{g.groupe}</span>}
                {g.liste.map((c) => (
                  <label key={c || 'max'} className="cd-option">
                    <input type="radio" name="cd-raccourci" checked={choix === c} onChange={() => raccourci(c)} />
                    {periodeDe(c, undefined, undefined, jour).label}
                  </label>
                ))}
              </div>
            ))}
          </div>
          <div className="cd-droite">
            <div className="cd-calendriers">
              <button type="button" className="cd-fleche" aria-label="Mois précédent" onClick={() => decaler(-1)}>
                ‹
              </button>
              {mois(gauche.a, gauche.m)}
              {mois(vue.a, vue.m)}
              <button type="button" className="cd-fleche" aria-label="Mois suivant" onClick={() => decaler(1)} disabled={vue.a * 12 + vue.m >= Number(jour.slice(0, 4)) * 12 + Number(jour.slice(5, 7)) - 1}>
                ›
              </button>
            </div>
            <div className="ligne entre" style={{ alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
              <span className="deux-lignes">
                <span className="fort">{debut ? `${court(debut)} – ${court(fin ?? debut)}` : `Depuis le début, jusqu’au ${dateFr(jour)}`}</span>
                <span className="petit">Dates à l’heure d’Alger. Un clic sur un jour, puis un autre, pour choisir tes dates.</span>
                {comparer !== undefined && (
                  <button type="button" className="cd-comparer" role="checkbox" aria-checked={avecAvant} onClick={() => setAvecAvant((v) => !v)}>
                    <span className={`buying-case${avecAvant ? ' on' : ''}`} aria-hidden="true">
                      {avecAvant && <Icone nom="coche" taille={12} />}
                    </span>
                    Comparer à la période d’avant
                  </button>
                )}
              </span>
              <span className="ligne" style={{ gap: 10 }}>
                <button type="button" className={classeBouton()} onClick={() => setOuvert(false)}>
                  Annuler
                </button>
                <button type="button" className={classeBouton('principal')} onClick={appliquer}>
                  Mettre à jour
                </button>
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
