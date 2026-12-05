'use client'

import { useState } from 'react'
import { OBJECTIFS_CAMPAGNE, cleObjectif, lieuxDe, partiesObjectif, performancesDe } from '@/lib/ads'

// Trois menus qui s'enchaînent, comme dans Meta : objectif de campagne, lieu de conversion, objectif de performance.
// Le formulaire reçoit « objectif » (la clé de coût, « Interactions · Conversations WhatsApp ») et « lieu ».
export function ChoixObjectif({ objectif = '', lieu = '', disabled, onChange, prefixe = '' }: { objectif?: string; lieu?: string; disabled?: boolean; onChange?: (objectif: string, lieu: string) => void; prefixe?: string }) {
  const depart = partiesObjectif(objectif)
  const connu = OBJECTIFS_CAMPAGNE.some((o) => o.nom === depart.campagne)
  const [campagne, setCampagne] = useState(connu ? depart.campagne : '')
  const lieuDepart = lieu && performancesDe(depart.campagne, lieu).length ? lieu : (lieuxDe(depart.campagne).find(([, p]) => p.includes(depart.performance))?.[0] ?? '')
  const [choixLieu, setLieu] = useState(connu ? lieuDepart : '')
  const [performance, setPerformance] = useState(connu ? depart.performance : '')

  const lieux = lieuxDe(campagne)
  const performances = performancesDe(campagne, choixLieu)
  const cle = campagne && choixLieu && performance ? cleObjectif(campagne, performance) : ''
  const changer = (c: string, l: string, p: string) => {
    setCampagne(c)
    setLieu(l)
    setPerformance(p)
    onChange?.(c && l && p ? cleObjectif(c, p) : '', c && l && p ? l : '')
  }

  return (
    <>
      <input type="hidden" name="objectif" value={cle} />
      <input type="hidden" name="lieu" value={choixLieu} />
      <div className="rangee">
        <div className="champ">
          <label htmlFor={`${prefixe}objectif_campagne`}>Objectif de campagne</label>
          <select
            id={`${prefixe}objectif_campagne`}
            className="choix"
            value={campagne}
            disabled={disabled}
            required
            onChange={(e) => {
              const l = lieuxDe(e.target.value)
              const l0 = l.length === 1 ? l[0][0] : ''
              const p = performancesDe(e.target.value, l0)
              changer(e.target.value, l0, p[0] ?? '')
            }}
          >
            <option value="">Choisir</option>
            {OBJECTIFS_CAMPAGNE.map((o) => (
              <option key={o.nom}>{o.nom}</option>
            ))}
          </select>
        </div>
        <div className="champ">
          <label htmlFor={`${prefixe}lieu_conversion`}>Lieu de conversion</label>
          <select
            id={`${prefixe}lieu_conversion`}
            className="choix"
            value={choixLieu}
            disabled={disabled || !campagne}
            required
            onChange={(e) => changer(campagne, e.target.value, performancesDe(campagne, e.target.value)[0] ?? '')}
          >
            <option value="">{campagne ? 'Choisir' : 'Choisis d’abord l’objectif'}</option>
            {lieux.map(([l]) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="champ">
        <label htmlFor={`${prefixe}performance`}>Objectif de performance</label>
        <select id={`${prefixe}performance`} className="choix" value={performance} disabled={disabled || !choixLieu} required onChange={(e) => changer(campagne, choixLieu, e.target.value)}>
          <option value="">{choixLieu ? 'Choisir' : 'Choisis d’abord le lieu de conversion'}</option>
          {performances.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </div>
    </>
  )
}
