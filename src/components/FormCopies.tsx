'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { dupliquerDansPlan } from '@/app/(app)/ads/actions'
import { Champ, Icone, Message, classeBouton } from './ui'

// « Dupliquer » comme dans Meta : un ad set (avec ses ads) ou un ad, en une ou plusieurs copies.
export function FormCopies({ quoi, id, campagneId, nom, sous, retour, note, apres }: { apres?: string; quoi: 'adset' | 'ad'; id: string; campagneId: string; nom: string; sous: string; retour: string; note: string }) {
  const [etat, action, enCours] = useActionState(dupliquerDansPlan, {})
  const [copies, setCopies] = useState(etat.valeurs?.copies ?? '1')
  const n = Math.floor(Number(copies))
  const juste = Number.isFinite(n) && n >= 1 && n <= 20
  return (
    <>
      <div>
        <h1>{quoi === 'adset' ? 'Dupliquer l’ad set' : 'Dupliquer l’ad'}</h1>
        <p className="sous">{sous}</p>
      </div>
      <form action={action}>
        {apres && <input type="hidden" name="apres" value={apres} />}
        <input type="hidden" name="quoi" value={quoi} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="campagne_id" value={campagneId} />
        <p className="fort" style={{ overflowWrap: 'anywhere' }}>{nom}</p>
        <div className="rangee">
          <Champ id="copies" label="Nombre de copies" taille="court" type="number" min={1} max={20} step={1} inputMode="numeric" value={copies} onChange={(e) => setCopies(e.target.value)} required aria-invalid={!juste || etat.champ === 'copies' || undefined} />
        </div>
        {!juste && <p className="erreur-champ">Entre 1 et 20 copies.</p>}
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>{note}</span>
        </p>
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
        <div className="actions">
          <Link href={apres ?? retour} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours || !juste}>
            <Icone nom="coche" />
            {juste && n > 1 ? `Créer ${n} copies` : 'Créer la copie'}
          </button>
        </div>
      </form>
    </>
  )
}
