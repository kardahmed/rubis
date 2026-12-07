import Link from 'next/link'
import type { ReactNode } from 'react'
import { ETATS_CAMPAGNE, nomCout, trouverObjectif } from '@/lib/ads'
import { nombre } from '@/lib/format'
import type { Campagne, ComptePub } from '@/lib/types'
import { Pastille } from './pastilles'

// Morceaux d'affichage communs aux écrans du plan média.

// Nom d'une campagne : il se coupe après un « _ », jamais au milieu d'un morceau.
export function NomCampagne({ nom }: { nom: string }) {
  const morceaux = nom.split('_')
  return (
    <span className="fort" style={{ overflowWrap: 'anywhere' }}>
      {morceaux.map((m, i) => (
        <span key={i}>
          {m}
          {i < morceaux.length - 1 && (
            <>
              _<wbr />
            </>
          )}
        </span>
      ))}
    </span>
  )
}

export function PastilleCampagne({ etat }: { etat: Campagne['etat'] }) {
  const genre = etat === 'encours' ? 'ok' : etat === 'pause' ? 'attention' : etat === 'terminee' ? 'neutre' : 'discret'
  return (
    <Pastille genre={genre} icone={etat === 'encours' || etat === 'terminee' ? 'coche' : 'horloge'}>
      {ETATS_CAMPAGNE[etat]}
    </Pastille>
  )
}

// « CBO, 2 ad sets, 3 ads »
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
export const structure = (c: Pick<Campagne, 'mode' | 'adsets'>) =>
  `${c.mode === 'abo' ? 'ABO' : 'CBO'}, ${pluriel(c.adsets.length, 'ad set')}, ${pluriel(c.adsets.reduce((s, a) => s + a.ads.length, 0), 'ad')}`

// Coût de la période d'une campagne : « CPM 1,20 $ » ou « 0,60 $ par conversation ».
export const coutDe = (c: Pick<Campagne, 'cout' | 'objectif'>) => nomCout(c.cout, trouverObjectif(c.objectif))
export const resultatsDe = (c: Pick<Campagne, 'objectif'>) => trouverObjectif(c.objectif)?.resultats ?? 'résultats'
export const compteDe = (comptes: ComptePub[], id: string) => comptes.find((x) => x.id === id)

export const Remarque = ({ children }: { children: ReactNode }) => (
  <p className="remarque">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none', marginTop: 2 }}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 7.5v.5" />
    </svg>
    <span>{children}</span>
  </p>
)

// État d'une campagne avec « Actions » dessous : lancer, mettre en pause, reprendre, arrêter, arrêter et relancer.
// Une campagne terminée n'a plus d'action.
// Une campagne envoyée à Meta mais pas publiée n'est pas « En cours » : elle attend en brouillon chez Meta.
export function EtatEtActions({ campagne }: { campagne: Pick<Campagne, 'id' | 'etat'> & Partial<Pick<Campagne, 'meta_campagne_id' | 'meta_publiee_le'>> }) {
  const brouillon = Boolean(campagne.meta_campagne_id) && !campagne.meta_publiee_le
  return (
    <div className="deux-lignes" style={{ alignItems: 'flex-start', gap: 5 }}>
      {brouillon ? (
        <Pastille genre="discret" icone="horloge">
          Brouillon sur Meta
        </Pastille>
      ) : (
        <PastilleCampagne etat={campagne.etat} />
      )}
      {campagne.etat !== 'terminee' && (
        <Link href={`/plan/actions?id=${campagne.id}`} className="lien petit" style={{ fontWeight: 600 }}>
          Actions
        </Link>
      )}
    </div>
  )
}

// Écart : le résultat moins l'objectif calculé. Vert quand l'objectif est dépassé, rouge quand la campagne est en retard.
export function Ecart({ resultat, objectif, retard }: { resultat: number; objectif: number; retard: boolean }) {
  if (objectif <= 0) return <span className="sous">—</span>
  const d = resultat - objectif
  const couleur = d >= 0 ? 'var(--vert)' : retard ? 'var(--sombre)' : undefined
  return (
    <div className="deux-lignes" style={{ alignItems: 'flex-end' }}>
      <span className="fort" style={{ color: couleur }}>
        {d >= 0 ? '+' : '−'}
        {nombre(Math.abs(d))}
      </span>
      <span className="petit">{Math.round((resultat / objectif) * 100)}&nbsp;% de l’objectif</span>
    </div>
  )
}
