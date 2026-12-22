'use client'

import { useState } from 'react'
import { Icone, classeBouton } from './ui'

// Copie un texte dans le presse-papiers et le dit. « bouton » : un vrai bouton (la légende pour le community manager).
export function Copier({ texte, label, bouton = false }: { texte: string; label: string; bouton?: boolean }) {
  const [copie, setCopie] = useState(false)
  return (
    <button
      type="button"
      className={bouton ? classeBouton('secondaire', 'petit') : 'lien petit'}
      style={bouton ? undefined : { display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}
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
      <Icone nom={copie ? 'coche' : bouton ? 'copier' : 'devis'} taille={14} />
      {copie ? 'Copié' : label}
    </button>
  )
}
