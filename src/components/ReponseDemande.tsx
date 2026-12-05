'use client'

import { useActionState, useState } from 'react'
import { accepterDemandePlan, refuserDemandePlan } from '@/app/(app)/ads/actions'
import { Champ, Icone, Message, classeBouton } from './ui'

// Ma réponse à une demande d'agence, dans « À valider » : j'accepte, ou je refuse avec un motif (obligatoire).
export function ReponseDemande({ id }: { id: string }) {
  const [etatA, accepter, enCoursA] = useActionState(accepterDemandePlan, {})
  const [etatR, refuser, enCoursR] = useActionState(refuserDemandePlan, {})
  const [refus, setRefus] = useState(false)
  return (
    <div className="pile" style={{ gap: 8, justifyItems: 'end' }}>
      {!refus ? (
        <div className="ligne" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button type="button" className={classeBouton()} onClick={() => setRefus(true)}>
            Refuser
          </button>
          <form action={accepter}>
            <input type="hidden" name="demande_id" value={id} />
            <button type="submit" className={classeBouton('principal')} disabled={enCoursA}>
              <Icone nom="coche" />
              Accepter
            </button>
          </form>
        </div>
      ) : (
        <form action={refuser} className="pile" style={{ gap: 8, minWidth: 260 }}>
          <input type="hidden" name="demande_id" value={id} />
          <Champ id={`motif-${id}`} name="motif" label="Motif du refus, obligatoire" maxLength={300} required autoFocus />
          <div className="ligne" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className={classeBouton()} onClick={() => setRefus(false)}>
              Annuler
            </button>
            <button type="submit" className={classeBouton('principal')} disabled={enCoursR}>
              Refuser la demande
            </button>
          </div>
        </form>
      )}
      {etatA.erreur && <Message genre="erreur">{etatA.erreur}</Message>}
      {etatR.erreur && <Message genre="erreur">{etatR.erreur}</Message>}
    </div>
  )
}
