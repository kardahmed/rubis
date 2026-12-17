'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { agirSurCampagne, retirerCampagnePassee } from '@/app/(app)/ads/actions'
import { ACTIONS, ETATS_CAMPAGNE } from '@/lib/ads'
import type { Campagne } from '@/lib/types'
import { NomCampagne, PastilleCampagne } from './plan'
import { Icone, Message, classeBouton } from './ui'

// Les actions sur une campagne de mon plan : elles dépendent de son état.
export function FormActionsCampagne({ campagne, sous, retour }: { campagne: Campagne; sous: string; retour: string }) {
  const [etat, action, enCours] = useActionState(agirSurCampagne, {})
  const possibles = ACTIONS[campagne.etat] ?? []
  const relancable = campagne.etat === 'encours' || campagne.etat === 'pause'
  return (
    <>
      <div>
        <h1>Actions sur la campagne</h1>
        <p className="sous">{sous}</p>
      </div>
      <div className="ligne">
        <NomCampagne nom={campagne.nom} />
        <PastilleCampagne etat={campagne.etat} />
      </div>
      {possibles.length === 0 && !campagne.passee && <p className="sous">Cette campagne est terminée : elle n’a plus d’action.</p>}
      {/* Entrée à la main, déjà terminée : une erreur de saisie se corrige en la retirant, puis en la rajoutant. */}
      {campagne.passee && (
        <form action={retirerCampagnePassee} className="ligne entre">
          <input type="hidden" name="id" value={campagne.id} />
          <div className="deux-lignes">
            <span className="fort">Retirer du plan</span>
            <span className="petit">Tu l’as entrée à la main : elle sort du plan, et ce qu’elle avait dépensé redevient à répartir.</span>
          </div>
          <button type="submit" className={classeBouton('secondaire')}>
            Retirer du plan
          </button>
        </form>
      )}
      <form action={action} className="pile">
        <input type="hidden" name="id" value={campagne.id} />
        {possibles.map(([code, label, effet]) => (
          <div key={code} className="ligne entre">
            <div className="deux-lignes">
              <span className="fort">{label}</span>
              <span className="petit">{effet}</span>
            </div>
            <button type="submit" name="action" value={code} className={classeBouton(code === 'lancer' || code === 'reprendre' ? 'principal' : 'secondaire')} disabled={enCours}>
              {label}
            </button>
          </div>
        ))}
        {relancable && (
          <div className="ligne entre">
            <div className="deux-lignes">
              <span className="fort">Arrêter et relancer</span>
              <span className="petit">Pour de nouvelles dates : elle s’arrête, et une nouvelle campagne se crée.</span>
            </div>
            <Link href={`/plan/relancer?id=${campagne.id}`} className={classeBouton()}>
              Arrêter et relancer
            </Link>
          </div>
        )}
        {etat.erreur && <Message genre="erreur">{etat.erreur}</Message>}
      </form>
      <div className="trait" />
      <h2>Les actions, selon l’état de la campagne</h2>
      <dl className="coordonnees">
        {Object.keys(ETATS_CAMPAGNE).map((e) => (
          <div key={e}>
            <dt>{ETATS_CAMPAGNE[e]}</dt>
            <dd>
              {e === 'terminee'
                ? 'Aucune action'
                : [...ACTIONS[e].map((a) => a[1]), ...(e === 'encours' || e === 'pause' ? ['Arrêter et relancer'] : [])].join(', ')}
            </dd>
          </div>
        ))}
      </dl>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Une campagne ne se lance pas sans créatif validé.</span>
      </p>
      <p className="remarque">
        <Icone nom="info" taille={16} />
        <span>Une fois lancée, une campagne ne change plus de dates. Pour d’autres dates, c’est « Arrêter et relancer ».</span>
      </p>
      <div className="actions">
        <Link href={retour} className={classeBouton()}>
          Fermer
        </Link>
      </div>
    </>
  )
}
