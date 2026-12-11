import { da } from '@/lib/format'
import type { ModePaiement } from '@/lib/types'

// Encaissé sur un compte (virement, chèque) ou en main (espèces) : rien d'autre, le reste c'est le comptable (10/12/2026).
const NOMS: [ModePaiement[], string][] = [
  [['virement', 'cheque'], 'Encaissé sur un compte'],
  [['especes'], 'Encaissé en main'],
]

export function ParMode({ paiements }: { paiements: { mode: ModePaiement; montant: number; timbre: number }[] }) {
  const total = paiements.reduce((a, p) => a + p.montant, 0)
  const timbres = paiements.reduce((a, p) => a + p.timbre, 0)
  return (
    <>
      {NOMS.map(([modes, nom]) => {
        const liste = paiements.filter((p) => modes.includes(p.mode))
        const montant = liste.reduce((a, p) => a + p.montant, 0)
        return (
          <div className="mode" key={nom}>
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
