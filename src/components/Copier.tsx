'use client'

import { useState } from 'react'
import { Icone } from './ui'

// Copie un texte dans le presse-papiers et le dit.
export function Copier({ texte, label }: { texte: string; label: string }) {
  const [copie, setCopie] = useState(false)
  return (
    <button
      type="button"
      className="lien petit"
      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texte)
          setCopie(true)
          setTimeout(() => setCopie(false), 2000)
        } catch {
          setCopie(false)
        }
      }}
    >
      <Icone nom={copie ? 'coche' : 'devis'} taille={14} />
      {copie ? 'Copié' : label}
    </button>
  )
}
