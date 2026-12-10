'use client'

import { Icone, classeBouton } from './ui'

// Ouvre l'impression du navigateur : « Enregistrer en PDF » y donne le fichier.
export function Imprimer({ label }: { label: string }) {
  return (
    <button type="button" className={classeBouton('principal')} onClick={() => window.print()}>
      <Icone nom="telecharger" />
      {label}
    </button>
  )
}
