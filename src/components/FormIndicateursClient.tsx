'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { enregistrerIndicateurs } from '@/app/(app)/clients/actions'
import { FAMILLES_CLIENT, INDICATEURS_CLIENT } from '@/lib/colonnes-client'
import { Coche, sansAccent } from './colonnes-commun'
import { Message, classeBouton } from './ui'

// « Indicateurs dans son espace » (maquette validée le 17/12/2026) : je coche ce qu'un client a le droit de voir dans le
// tableau de ses campagnes. Les mêmes familles et les mêmes cases que sa fenêtre « Personnaliser les colonnes ».
// Ce qui est décoché part avec le formulaire : il disparaît de son tableau et de sa fenêtre.
export function FormIndicateursClient({ id, caches: depart }: { id: string; caches: string[] }) {
  const [etat, action, enCours] = useActionState(enregistrerIndicateurs, {})
  const [caches, setCaches] = useState(depart)
  const [cherche, setCherche] = useState('')
  const basculer = (cle: string) => setCaches((l) => (l.includes(cle) ? l.filter((x) => x !== cle) : [...l, cle]))
  const voir = (n: string) => !cherche.trim() || sansAccent(n).includes(sansAccent(cherche.trim()))
  const total = INDICATEURS_CLIENT.length
  const autorises = total - caches.length
  return (
    <form action={action} className="indicateurs-espace">
      <input type="hidden" name="id" value={id} />
      {caches.map((cle) => (
        <input key={cle} type="hidden" name="cache" value={cle} />
      ))}
      <div className="colonnes-familles">
        <input type="search" className="saisie" value={cherche} onChange={(e) => setCherche(e.target.value)} placeholder="Chercher un indicateur" aria-label="Chercher un indicateur" />
        {FAMILLES_CLIENT.map(([famille, titre]) => {
          const items = INDICATEURS_CLIENT.filter((i) => i.famille === famille && voir(i.nom))
          if (items.length === 0) return null
          return (
            <div key={famille} className="colonnes-famille">
              <span className="colonnes-titre">{titre}</span>
              <div className="colonnes-grille">
                {items.map((i) => (
                  <Coche key={i.cle} on={!caches.includes(i.cle)} onClick={() => basculer(i.cle)}>
                    <span>{i.nom}</span>
                  </Coche>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      <div className="ligne entre" style={{ gap: 10 }}>
        <b>
          {autorises} indicateur{autorises > 1 ? 's' : ''} autorisé{autorises > 1 ? 's' : ''} sur {total}
        </b>
        <div className="ligne" style={{ gap: 10 }}>
          <Link href={`/clients/${id}?onglet=espace`} className={classeBouton()}>
            Annuler
          </Link>
          <button type="submit" className={classeBouton('principal')} disabled={enCours}>
            Enregistrer
          </button>
        </div>
      </div>
    </form>
  )
}
