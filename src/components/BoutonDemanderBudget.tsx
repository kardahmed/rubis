'use client'

import { useActionState } from 'react'
import { demanderBudget } from '@/app/(espace)/espace/actions'
import { Icone, Message, classeBouton } from './ui'

// « Demander ce budget » : la base relit l'analyse ; la demande part comme une demande de campagne.
export function BoutonDemanderBudget({ analyse, societe }: { analyse: string; societe: string }) {
  const [etat, action, enCours] = useActionState(demanderBudget, {})
  return (
    <form action={action} className="pile" style={{ gap: 10 }}>
      <input type="hidden" name="analyse" value={analyse} />
      <input type="hidden" name="societe" value={societe} />
      <div className="ligne" style={{ gap: 10 }}>
        <button type="submit" className={classeBouton('principal')} disabled={enCours}>
          <Icone nom="envoi" />
          {enCours ? 'Envoi…' : 'Demander ce budget'}
        </button>
      </div>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
    </form>
  )
}
