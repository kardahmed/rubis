'use client'

import { useActionState } from 'react'
import { accepterDevis } from '@/app/(espace)/espace/actions'
import { Icone, Message, classeBouton } from './ui'

// Le bouton « Accepter le devis » de l'espace client, avec sa réponse.
export function FormAccepterDevis({ id }: { id: string }) {
  const [etat, action, enCours] = useActionState(accepterDevis, {})
  return (
    <form action={action} className="pile">
      <input type="hidden" name="id" value={id} />
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      {etat.ok ? (
        <Message genre="ok">{etat.ok}</Message>
      ) : (
        <div className="ligne">
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            <Icone nom="coche" />
            Accepter le devis
          </button>
        </div>
      )}
    </form>
  )
}
