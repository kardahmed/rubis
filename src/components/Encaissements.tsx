import { da } from '@/lib/format'
import type { ModePaiement } from '@/lib/types'

const NOMS: [ModePaiement, string][] = [
  ['virement', 'Virement'],
  ['cheque', 'Chèque'],
  ['especes', 'Espèces'],
]

// Encaissé par mode de paiement : les trois modes entrent dans le chiffre d'affaires à déclarer.
export function ParMode({ paiements }: { paiements: { mode: ModePaiement; montant: number; timbre: number }[] }) {
  const total = paiements.reduce((a, p) => a + p.montant, 0)
  const timbres = paiements.reduce((a, p) => a + p.timbre, 0)
  return (
    <>
      {NOMS.map(([mode, nom]) => {
        const liste = paiements.filter((p) => p.mode === mode)
        const montant = liste.reduce((a, p) => a + p.montant, 0)
        return (
          <div className="mode" key={mode}>
            <div className="cle-valeur">
              <div>
                <span className="fort">{nom}</span>
                <span className="petit">
                  {liste.length} paiement{liste.length > 1 ? 's' : ''}
                </span>
              </div>
              <span>{da(montant)}</span>
            </div>
            <div className="jauge neutre">
              <div style={{ width: `${total ? Math.round((montant / total) * 100) : 0}%` }} />
            </div>
          </div>
        )
      })}
      <div className="pied-bloc">
        <span>Droit de timbre collecté sur les espèces</span>
        <span>{da(timbres)}</span>
      </div>
    </>
  )
}
