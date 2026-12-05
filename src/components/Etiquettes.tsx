'use client'

import { useId, useState } from 'react'
import { Icone } from './ui'

// Une liste d'étiquettes : on tape, Entrée ajoute, la croix retire. Le formulaire reçoit la liste en JSON dans `name`.
export function Etiquettes({ name, label, defaut = [], suggestions = [], placeholder, exclu = false, onChange }: { name: string; label: string; defaut?: string[]; suggestions?: string[]; placeholder?: string; exclu?: boolean; onChange?: (liste: string[]) => void }) {
  const [liste, setListeBrute] = useState(defaut)
  const setListe = (l: string[]) => {
    setListeBrute(l)
    onChange?.(l)
  }
  const [saisie, setSaisie] = useState('')
  const id = useId()
  const ajouter = (v: string) => {
    const t = v.trim().slice(0, 80)
    if (t && !liste.includes(t) && liste.length < 30) setListe([...liste, t])
    setSaisie('')
  }
  return (
    <div className="champ">
      <label htmlFor={id}>{label}</label>
      <input type="hidden" name={name} value={JSON.stringify(liste)} />
      {liste.length > 0 && (
        <ul className="zones-choisies" style={{ marginBottom: 8 }}>
          {liste.map((l) => (
            <li key={l} className={exclu ? 'puce-zone exclu' : 'puce-zone neutre'}>
              {l}
              <button type="button" onClick={() => setListe(liste.filter((x) => x !== l))} aria-label={`Retirer ${l}`}>
                <Icone nom="croix" taille={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        className="saisie"
        list={suggestions.length ? `${id}-s` : undefined}
        autoComplete="off"
        placeholder={placeholder}
        value={saisie}
        onChange={(e) => {
          const v = e.target.value
          // Un choix dans la liste proposée s'ajoute tout de suite.
          if (suggestions.includes(v)) ajouter(v)
          else setSaisie(v)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            ajouter(saisie)
          }
        }}
        onBlur={() => saisie && ajouter(saisie)}
      />
      {suggestions.length > 0 && (
        <datalist id={`${id}-s`}>
          {suggestions.filter((s) => !liste.includes(s)).map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </div>
  )
}
