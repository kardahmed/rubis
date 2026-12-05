'use client'

import { useEffect, useRef, useState } from 'react'

// Un menu déroulant à choix multiples : il s'affiche comme un menu (« Toutes les langues ▾ ») et s'ouvre sur des cases.
// Le formulaire reçoit la liste en JSON dans `name`.
export function ChoixMultiple({ id, name, label, options, defaut = [], vide, onChange }: { id: string; name: string; label: string; options: string[]; defaut?: string[]; vide: string; onChange?: (choisis: string[]) => void }) {
  const [choisis, setChoisisBrut] = useState(defaut)
  const setChoisis = (l: string[]) => {
    setChoisisBrut(l)
    onChange?.(l)
  }
  const [ouvert, setOuvert] = useState(false)
  const boite = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ouvert) return
    const fermer = (e: MouseEvent) => {
      if (boite.current && !boite.current.contains(e.target as Node)) setOuvert(false)
    }
    document.addEventListener('mousedown', fermer)
    return () => document.removeEventListener('mousedown', fermer)
  }, [ouvert])
  return (
    <div className="champ" ref={boite}>
      <label htmlFor={id}>{label}</label>
      <input type="hidden" name={name} value={JSON.stringify(choisis)} />
      <div className="multiple">
        <button id={id} type="button" className="choix multiple-bouton" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
          {choisis.length ? choisis.join(', ') : vide}
        </button>
        {ouvert && (
          <div className="liste-zones" role="listbox" aria-multiselectable="true">
            {options.map((o) => (
              <label key={o} className="case">
                <input type="checkbox" checked={choisis.includes(o)} onChange={(e) => setChoisis(e.target.checked ? [...choisis, o] : choisis.filter((x) => x !== o))} />
                {o}
              </label>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
