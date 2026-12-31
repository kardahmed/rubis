import Link from 'next/link'
import { changerEtatBudgetLlc } from '@/app/(app)/llc/budgets/actions'
import { dateFr } from '@/lib/calculs'
import { liensBudgetsLlc, listerBudgetsLlc } from '@/lib/donnees-llc'
import { dollarsCampagneLlc, listerCampagnesClientLlc } from '@/lib/donnees-llc-campagnes'
import { usd } from '@/lib/format'
import { commissionBudgetLlc, dollarsBudgetLlc, montantLlc, nomBudgetLlc, type ClientLlc } from '@/lib/llc'
import { Pastille } from './pastilles'
import { Icone, LienBouton, Tuiles, classeBouton } from './ui'

const arrondi = (n: number) => Math.round(n * 100) / 100

// L'onglet Budget Ads de la fiche d'un client de la LLC (31/12/2026) : ses bons de commande et budgets payés d'avance, le vrai
// budget pub de chacun en dollars, ce que ses campagnes rattachées ont dépensé et ce qui reste à dépenser.
export async function BudgetsLlc({ client }: { client: ClientLlc }) {
  const [budgets, campagnes, liens] = await Promise.all([listerBudgetsLlc(client.id), listerCampagnesClientLlc(client.id), liensBudgetsLlc(client.id)])
  const lignes = budgets.map((b) => {
    const siennes = campagnes.filter((c) => liens.get(c.id) === b.id)
    const montants = siennes.map(dollarsCampagneLlc)
    const dollars = dollarsBudgetLlc(b)
    const depense = arrondi(montants.reduce<number>((t, d) => t + (d ?? 0), 0))
    return { b, dollars, depense, reste: arrondi(dollars - depense), n: siennes.length, inconnu: montants.some((d) => d === null) }
  })
  const ouverts = lignes.filter((l) => l.b.etat === 'ouvert')
  const somme = (cle: 'dollars' | 'depense' | 'reste') => arrondi(ouverts.reduce((t, l) => t + l[cle], 0))

  if (lignes.length === 0)
    return (
      <div className="bloc vide">
        <p>Aucun budget Ads pour {client.nom}.</p>
        <LienBouton href={`/llc/clients/${client.id}/budget`} icone="plus">
          Nouveau bon de commande
        </LienBouton>
      </div>
    )
  return (
    <>
      <Tuiles
        chiffres={[
          { label: 'Vrai budget pub, budgets ouverts', valeur: usd(somme('dollars')) },
          { label: 'Dépensé', valeur: usd(somme('depense')) },
          { label: 'Reste à dépenser', valeur: usd(somme('reste')), ton: somme('reste') < 0 ? 'alerte' : 'vert' },
        ]}
      />
      <div className="tableau bloc pj-defile haut">
        <table style={{ minWidth: 1040 }}>
          <thead>
            <tr>
              <th scope="col">Budget</th>
              <th scope="col" className="num">
                Vendu au client
              </th>
              <th scope="col" className="num">
                Vrai budget pub
              </th>
              <th scope="col" className="num">
                Dépensé
              </th>
              <th scope="col" className="num">
                Reste à dépenser
              </th>
              <th scope="col">Campagnes</th>
              <th scope="col">État</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map(({ b, dollars, depense, reste, n, inconnu }) => (
              <tr key={b.id}>
                <td>
                  <div className="deux-lignes">
                    {b.genre === 'bc' ? (
                      <a href={`/llc/budgets/${b.id}/pdf`} target="_blank" rel="noreferrer" className="numero">
                        {nomBudgetLlc(b)}
                      </a>
                    ) : b.facture_id ? (
                      <Link href={`/llc/factures/${b.facture_id}`} className="fort">
                        {nomBudgetLlc(b)}
                      </Link>
                    ) : (
                      <span className="fort">{nomBudgetLlc(b)}</span>
                    )}
                    <span className="petit">{dateFr(b.date)}</span>
                  </div>
                </td>
                <td className="num">
                  <div className="deux-lignes" style={{ alignItems: 'flex-end' }}>
                    <span className="fort">{montantLlc(b.budget, b.devise)}</span>
                    <span className="petit">+ {montantLlc(commissionBudgetLlc(b), b.devise)} de commission</span>
                  </div>
                </td>
                <td className="num fort">{usd(dollars)}</td>
                <td className="num">{inconnu ? `${usd(depense)} +` : usd(depense)}</td>
                <td className={`num fort${reste < 0 ? ' alerte' : ''}`}>{usd(reste)}</td>
                <td>
                  <Link href={`/llc/clients/${client.id}/budgets/${b.id}/campagnes`} className={classeBouton('action', 'bas')}>
                    {n ? `${n} campagne${n > 1 ? 's' : ''}` : 'Rattacher'}
                  </Link>
                </td>
                <td>
                  <form action={changerEtatBudgetLlc} className="ligne" style={{ gap: 8 }}>
                    <input type="hidden" name="id" value={b.id} />
                    <input type="hidden" name="etat" value={b.etat === 'ouvert' ? 'termine' : 'ouvert'} />
                    {b.etat === 'ouvert' ? (
                      <Pastille genre="ok" icone="coche">
                        Ouvert
                      </Pastille>
                    ) : (
                      <Pastille genre="discret" icone="croix">
                        Terminé
                      </Pastille>
                    )}
                    <button type="submit" className="btn-icone" aria-label={b.etat === 'ouvert' ? `Terminer ${nomBudgetLlc(b)}` : `Rouvrir ${nomBudgetLlc(b)}`} title={b.etat === 'ouvert' ? 'Terminer' : 'Rouvrir'}>
                      <Icone nom={b.etat === 'ouvert' ? 'croix' : 'cycle'} />
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
