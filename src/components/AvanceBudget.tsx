import { dateFr } from '@/lib/calculs'
import { budgetsPourLots, lireTresorerie } from '@/lib/donnees-tresorerie'
import { direNumeros } from '@/lib/budgets'
import { da, usd } from '@/lib/format'
import { calculerLots } from '@/lib/lots'
import { tauxLisible } from '@/lib/tresorerie'

// « Avancé par toi » (lot 5, maquette validée le 09/12/2026) : les dollars d'un budget Ads pris dans tes lots,
// ce qu'ils t'ont coûté, ce que la facture du budget t'a rendu, et la marge de change.
export async function AvanceBudget({ budgetId }: { budgetId: string }) {
  const [t, budgets] = await Promise.all([lireTresorerie(), budgetsPourLots()])
  const compte = t.comptes.find((c) => c.devise === 'USD')
  if (!compte) return null
  const r = calculerLots(compte, t.mouvements, budgets)
  const b = r.budgets.find((x) => x.id === budgetId)
  if (!b) return null
  // Ce que les factures du budget ont rapporté : toutes celles du même devis pour un budget payé d'avance en tranches.
  const numeros = b.factures ?? []
  const rembourse = Math.min(b.paye ?? 0, b.facture)
  const avance = b.coutTotal
  return (
    <section className="pile carte">
      <h2>Avancé par toi</h2>
      <div className="cle-valeur">
        <span>Budget du client</span>
        <span>
          {usd(b.quantite)} à {tauxLisible(b.taux)} DA, soit {da(b.facture)}
        </span>
      </div>
      <div className="cle-valeur">
        <span>Avancé par toi (coût de tes dollars)</span>
        <span>{avance === null ? 'coût inconnu' : da(avance)}</span>
      </div>
      <div className="cle-valeur">
        <span>Remboursé par {numeros.length > 1 ? `les factures ${direNumeros(numeros)}` : numeros.length ? `la facture ${numeros[0]}` : 'la facture'}</span>
        <span>{da(rembourse)}</span>
      </div>
      <div className="cle-valeur fort">
        <span>Reste à rembourser</span>
        <span>{da(Math.max(0, b.facture - rembourse))}</span>
      </div>
      {b.marge !== null && (
        <div className="cle-valeur fort">
          <span>Marge de change</span>
          <span>{da(b.marge)}</span>
        </div>
      )}
      <div className="trait" />
      <h3 style={{ margin: 0 }}>D’où viennent les dollars</h3>
      {b.prises.map((p, i) => (
        <div key={i} className="cle-valeur">
          <span>
            {p.lot ? r.nomsLots.get(p.lot) : 'Sans lot'}
            {p.lot && <span className="petit"> · acheté le {dateFr(r.lots.find((l) => l.cle === p.lot)!.date)}</span>}
          </span>
          <span>
            {usd(p.quantite)} {p.cout === null ? '(coût inconnu)' : `à ${tauxLisible(p.cout)} DA = ${da(p.quantite * p.cout)}`}
          </span>
        </div>
      ))}
      {rembourse < b.facture && <p className="remarque">Tant que la facture n’est pas payée, c’est ton argent qui tourne.</p>}
    </section>
  )
}
