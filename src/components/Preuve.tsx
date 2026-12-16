import { ETATS_CONNAISSANCE, PREUVES, type EtatConnaissance, type Preuve } from '@/lib/connaissances'
import { Icone } from './ui'

const ICONES = { officiel: 'sceau', observe: 'oeil', toi: 'coche' } as const

// La preuve d'une connaissance : Officiel, Observé ailleurs, Vérifié chez toi (maquette validée le 16/12/2026).
export function PastillePreuve({ preuve }: { preuve: Preuve }) {
  const p = PREUVES[preuve]
  return (
    <span className={`preuve ${p.classe}`}>
      <Icone nom={ICONES[preuve]} taille={13} />
      {p.nom}
    </span>
  )
}

// L'état d'une connaissance : Nigrou ne se sert que de ce qui est validé.
export function PastilleEtatConnaissance({ etat }: { etat: EtatConnaissance }) {
  const [nom, ton] = ETATS_CONNAISSANCE[etat]
  return <span className={`pastille ${ton}`.trim()}>{nom}</span>
}
