'use client'

import { useFormStatus } from 'react-dom'
import { Icone, classeBouton } from './ui'

// « Recadrer le chèque » : la lecture prend quelques secondes, le bouton l'indique.
export function BoutonEnvoi() {
  const { pending } = useFormStatus()
  return (
    <button type="submit" className={classeBouton('nu', 'bas')} disabled={pending} title="Garder le chèque seul, à l’endroit">
      <Icone nom="scan" />
      {pending ? 'Recadrage…' : 'Recadrer le chèque'}
    </button>
  )
}
