import Link from 'next/link'
import type { ReactNode } from 'react'
import { TeteNigrou } from './TeteNigrou'
import { Icone } from './ui'

// Le haut des pages de Nigrou : sa tête, un titre, et ses onglets (proposition validée avec la maquette du 16/12/2026).
// « Aujourd'hui » est la page d'avant, inchangée. Un onglet n'apparaît que quand sa page existe.
// Avec « retour » (la page d'une analyse) : un lien de retour à la place des onglets, comme sur la maquette.
const ONGLETS: [string, string, string][] = [
  ['aujourdhui', 'Aujourd’hui', '/nigrou'],
  ['analyses', 'Analyses', '/nigrou/analyses'],
  ['connaissances', 'Connaissances', '/nigrou/connaissances'],
]
export function EnteteNigrou({
  onglet,
  titre = 'Nigrou',
  sous,
  droite,
  actions,
  retour,
}: {
  onglet: 'aujourdhui' | 'analyses' | 'connaissances'
  titre?: string
  sous?: ReactNode
  droite?: ReactNode
  actions?: ReactNode
  retour?: { href: string; label: string }
}) {
  return (
    <header className="pile" style={{ gap: 14 }}>
      {retour && (
        <Link href={retour.href} className="retour" style={{ margin: '0 0 -6px -6px' }}>
          <Icone nom="gauche" />
          {retour.label}
        </Link>
      )}
      <div className="ligne entre" style={{ alignItems: 'flex-end', flexWrap: 'wrap', gap: 16 }}>
        <div className="pile" style={{ gap: 4, minWidth: 0, flex: '1 1 520px' }}>
          <div className="ligne" style={{ gap: 12 }}>
            <TeteNigrou taille={44} />
            <h1 style={{ margin: 0, minWidth: 0, overflowWrap: 'anywhere' }}>{titre}</h1>
            {droite}
          </div>
          {sous && (
            <p className="sous" style={{ margin: 0 }}>
              {sous}
            </p>
          )}
        </div>
        {actions && <div className="actions">{actions}</div>}
      </div>
      {!retour && (
        <nav className="onglets controle" aria-label="Pages de Nigrou" style={{ alignSelf: 'flex-start' }}>
          {ONGLETS.map(([cle, nom, href]) => (
            <Link key={cle} href={href} aria-current={cle === onglet ? 'true' : undefined}>
              {nom}
            </Link>
          ))}
        </nav>
      )}
    </header>
  )
}
