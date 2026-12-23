'use client'

import { useEffect, useRef, useState } from 'react'
import { classeBouton } from './ui'

// Le bas de la page « Relier les campagnes TikTok » : combien de campagnes sont cochées (ou choisies dans un menu),
// et le bouton qui les relie toutes. Le compte suit chaque case cochée ou décochée.
export function ComptesCoches({ depart }: { depart: number }) {
  const ici = useRef<HTMLDivElement>(null)
  const [n, setN] = useState(depart)
  useEffect(() => {
    const form = ici.current?.closest('form')
    if (!form) return
    const compter = () => {
      const coches = form.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name="lier"]:checked').length
      const choisies = [...form.querySelectorAll<HTMLSelectElement>('select[data-choix]')].filter((s) => s.value).length
      setN(coches + choisies)
    }
    form.addEventListener('change', compter)
    return () => form.removeEventListener('change', compter)
  }, [])
  return (
    <div ref={ici} className="ligne entre" style={{ alignItems: 'center' }}>
      <span className="sous">{n > 1 ? `${n} campagnes cochées` : n === 1 ? '1 campagne cochée' : 'Aucune campagne cochée'}</span>
      <button type="submit" className={classeBouton('principal')} disabled={n === 0}>
        {n > 1 ? `Relier les ${n} campagnes` : n === 1 ? 'Relier la campagne' : 'Relier'}
      </button>
    </div>
  )
}
