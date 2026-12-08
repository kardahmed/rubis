'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { ConversationNigrou } from './ConversationNigrou'
import { Icone } from './ui'
import { TeteNigrou } from './TeteNigrou'

// Nigrou sur chaque page de mon côté, en bas à droite. Il sait sur quel écran je suis.
export function WidgetNigrou() {
  const chemin = usePathname()
  const [ouvert, setOuvert] = useState(false)
  if (chemin.startsWith('/nigrou')) return null
  return ouvert ? (
    <div className="nigrou-widget" role="dialog" aria-label="Nigrou">
      <div className="nigrou-tete">
        <TeteNigrou taille={36} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="fort">Nigrou</div>
          <div className="petit">Il voit tout, même dans le noir</div>
        </div>
        <Link href="/nigrou" className="btn-icone" aria-label="Ouvrir la page de Nigrou" onClick={() => setOuvert(false)}>
          <Icone nom="droite" />
        </Link>
        <button type="button" className="btn-icone" aria-label="Fermer" onClick={() => setOuvert(false)}>
          <Icone nom="croix" />
        </button>
      </div>
      <ConversationNigrou chemin={chemin} compacte />
    </div>
  ) : (
    <button type="button" className="nigrou-lanceur" aria-label="Parler à Nigrou" onClick={() => setOuvert(true)}>
      <TeteNigrou taille={40} />
    </button>
  )
}
