'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { renommerGroupe } from '@/app/(app)/clients/actions'
import type { Groupe } from '@/lib/types'
import { Champ, Icone, Message, classeBouton } from './ui'

export function FormGroupe({ groupe }: { groupe: Groupe }) {
  const [etat, action, enCours] = useActionState(renommerGroupe, {})
  return (
    <form action={action}>
      <input type="hidden" name="id" value={groupe.id} />
      <Champ id="nom" label="Nom du groupe" maxLength={120} required defaultValue={etat.valeurs?.nom ?? groupe.nom} />
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      <div className="actions">
        <Link href={`/clients/groupe/${groupe.id}`} className={classeBouton()}>
          Annuler
        </Link>
        <button type="submit" className={classeBouton('principal')} disabled={enCours}>
          <Icone nom="coche" />
          Enregistrer
        </button>
      </div>
    </form>
  )
}
