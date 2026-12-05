'use client'

import { useMemo, useState } from 'react'
import { PAYS, WILAYAS, ecrireZone, lireZone } from '@/lib/ads'
import { Icone } from './ui'

// Choisir plusieurs lieux, comme dans Meta : on inclut ou on exclut des pays et des wilayas.
// Le champ envoie une seule ligne, « Alger, Blida, sauf Oran ».
export function ChoixZones({ id = 'zone', label = 'Zone', defaultValue = '', disabled, onChange }: { id?: string; label?: string; defaultValue?: string; disabled?: boolean; onChange?: (zone: string) => void }) {
  const depart = lireZone(defaultValue.replace('Toute l’Algérie', 'Algérie'))
  const [inclus, setInclus] = useState(depart.inclus)
  const [exclus, setExclus] = useState(depart.exclus)
  const [mode, setMode] = useState<'inclure' | 'exclure'>('inclure')
  const [cherche, setCherche] = useState('')
  const [ouvert, setOuvert] = useState(false)

  const pris = new Set([...inclus, ...exclus])
  const norme = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const groupes = useMemo(() => {
    const q = norme(cherche.trim())
    const garder = (l: string[]) => l.filter((x) => !pris.has(x) && (!q || norme(x).includes(q)))
    return [
      { titre: 'Pays', lieux: garder(PAYS) },
      { titre: 'Wilayas d’Algérie', lieux: garder([...WILAYAS].sort((a, b) => a.localeCompare(b, 'fr'))) },
    ].filter((g) => g.lieux.length)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cherche, inclus, exclus])

  const changer = (i: string[], e: string[]) => {
    setInclus(i)
    setExclus(e)
    onChange?.(ecrireZone(i, e))
  }
  const ajouter = (lieu: string) => {
    if (mode === 'inclure') changer([...inclus, lieu], exclus)
    else changer(inclus, [...exclus, lieu])
    setCherche('')
  }
  const retirer = (lieu: string) => changer(inclus.filter((x) => x !== lieu), exclus.filter((x) => x !== lieu))

  return (
    <div className="champ">
      <label htmlFor={`${id}-cherche`}>{label}</label>
      <input type="hidden" name={id} value={ecrireZone(inclus, exclus)} />
      <div className="zones">
        {(inclus.length > 0 || exclus.length > 0) && (
          <ul className="zones-choisies" aria-label="Lieux choisis">
            {inclus.map((l) => (
              <li key={l} className="puce-zone">
                <Icone nom="coche" taille={14} />
                {l}
                {!disabled && (
                  <button type="button" onClick={() => retirer(l)} aria-label={`Retirer ${l}`}>
                    <Icone nom="croix" taille={14} />
                  </button>
                )}
              </li>
            ))}
            {exclus.map((l) => (
              <li key={l} className="puce-zone exclu">
                <span>Sauf</span>
                {l}
                {!disabled && (
                  <button type="button" onClick={() => retirer(l)} aria-label={`Retirer ${l}`}>
                    <Icone nom="croix" taille={14} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!disabled && (
          <div className="zones-recherche">
            <select className="choix" value={mode} onChange={(e) => setMode(e.target.value as 'inclure' | 'exclure')} aria-label="Inclure ou exclure">
              <option value="inclure">Inclure</option>
              <option value="exclure">Exclure</option>
            </select>
            <div className="zones-saisie">
              <input
                id={`${id}-cherche`}
                className="saisie"
                placeholder="Rechercher un pays ou une wilaya"
                autoComplete="off"
                value={cherche}
                onChange={(e) => {
                  setCherche(e.target.value)
                  setOuvert(true)
                }}
                onFocus={() => setOuvert(true)}
                onBlur={() => setTimeout(() => setOuvert(false), 150)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    // Le lieu qui porte exactement ce nom passe devant (« Alger » plutôt que « Algérie »).
                    const tous = groupes.flatMap((g) => g.lieux)
                    const choix = tous.find((l) => norme(l) === norme(cherche.trim())) ?? tous[0]
                    if (choix) ajouter(choix)
                  }
                  if (e.key === 'Escape') setOuvert(false)
                }}
              />
              {ouvert && groupes.length > 0 && (
                <div className="liste-zones" role="listbox">
                  {groupes.map((g) => (
                    <div key={g.titre}>
                      <p className="liste-zones-titre">{g.titre}</p>
                      {g.lieux.map((l) => (
                        <button key={l} type="button" role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => ajouter(l)}>
                          {l}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
