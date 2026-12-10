import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Pastille } from '@/components/pastilles'
import { Entete, LienBouton, Tuiles } from '@/components/ui'
import { dateFr } from '@/lib/calculs'
import { budgetsPourLots, lireTresorerie } from '@/lib/donnees-tresorerie'
import { da } from '@/lib/format'
import { calculerLots, type Prise } from '@/lib/lots'
import { enDeviseCompte, tauxLisible } from '@/lib/tresorerie'

export const metadata: Metadata = { title: 'Lots de devises' }

// Les lots d'un compte en devises : chaque achat garde son coût, les sorties et les budgets les consomment du plus ancien au plus récent.
export default async function PageLots({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [t, budgets] = await Promise.all([lireTresorerie(), budgetsPourLots()])
  const compte = t.comptes.find((c) => c.id === id)
  if (!compte || compte.devise === 'DZD') notFound()
  const r = calculerLots(compte, t.mouvements, compte.devise === 'USD' ? budgets : [])
  const m = (n: number) => enDeviseCompte(n, compte.devise)
  const mot = compte.devise === 'USD' ? 'dollars' : 'euros'
  const pris = (prises: Prise[]) => prises.map((p) => `${m(p.quantite)} ${p.lot ? r.nomsLots.get(p.lot) : 'sans lot'}`).join(', ')
  const margeTotale = r.budgets.reduce((s, b) => s + (b.marge ?? 0), 0)

  return (
    <>
      <Entete
        retour={{ href: `/tresorerie/${compte.id}`, label: compte.nom }}
        titre={`${compte.nom} · lots de ${mot}`}
        sous={`Chaque achat de ${mot} garde son coût. Les sorties et les budgets prennent d’abord le lot le plus ancien.`}
        actions={
          <LienBouton href="/tresorerie/mouvement" genre="principal" icone="plus">
            Acheter des {mot}
          </LienBouton>
        }
      />
      <Tuiles
        chiffres={[
          { label: `${mot[0].toUpperCase()}${mot.slice(1)} en stock`, valeur: m(r.enStock), note: r.coutMoyen ? `Coût moyen ${tauxLisible(r.coutMoyen)} DA, soit ${da(r.valeur)}` : 'Coût inconnu (départ du compte)' },
          ...(compte.devise === 'USD'
            ? [{ label: 'Marge de change', valeur: da(margeTotale), note: `Sur ${r.budgets.filter((b) => b.marge !== null).length} budget${r.budgets.length > 1 ? 's' : ''} dont le coût est connu` }]
            : []),
        ]}
      />
      <section className="pile">
        <h2>Tes achats de {mot}</h2>
        {r.lots.length === 0 ? (
          <p className="sous">Aucun achat pour l’instant : « Acheter des {mot} » crée un lot avec son coût.</p>
        ) : (
          <div className="tableau bloc">
            <table>
              <thead>
                <tr>
                  <th scope="col">Lot</th>
                  <th scope="col">Acheté le</th>
                  <th scope="col" className="num">Achetés</th>
                  <th scope="col" className="num">Ton coût par {compte.devise === 'USD' ? '$' : '€'}</th>
                  <th scope="col" className="num">Reste</th>
                  <th scope="col">État</th>
                </tr>
              </thead>
              <tbody>
                {r.lots.map((l) => (
                  <tr key={l.cle}>
                    <td className="fort">{l.nom}</td>
                    <td>{dateFr(l.date)}</td>
                    <td className="num">{m(l.quantite)}</td>
                    <td className="num">{l.cout === null ? <span className="sous">inconnu</span> : `${tauxLisible(l.cout)} DA`}</td>
                    <td className="num fort">{m(l.reste)}</td>
                    <td>{l.reste > 0 ? <Pastille genre="ok" icone="coche">En stock</Pastille> : <Pastille genre="discret" icone="croix">Épuisé</Pastille>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {compte.devise === 'USD' && r.budgets.length > 0 && (
        <section className="pile">
          <h2>Budgets Ads des clients</h2>
          <div className="tableau bloc">
            <table style={{ minWidth: 900 }}>
              <thead>
                <tr>
                  <th scope="col">Budget</th>
                  <th scope="col">Pris sur</th>
                  <th scope="col" className="num">Taux facturé</th>
                  <th scope="col" className="num">Coût total</th>
                  <th scope="col" className="num">Facturé total</th>
                  <th scope="col" className="num">Marge</th>
                </tr>
              </thead>
              <tbody>
                {r.budgets.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <div className="deux-lignes">
                        <span className="fort">{b.nom}</span>
                        <span className="petit">
                          {m(b.quantite)}, le {dateFr(b.date)}
                        </span>
                      </div>
                    </td>
                    <td>{pris(b.prises)}</td>
                    <td className="num">{tauxLisible(b.taux)} DA</td>
                    <td className="num">{b.coutTotal === null ? <span className="sous">inconnu</span> : da(b.coutTotal)}</td>
                    <td className="num">{da(b.facture)}</td>
                    <td className="num fort">{b.marge === null ? <span className="sous">—</span> : da(b.marge)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="remarque">
            <span>Le taux facturé se fixe sur le budget du client. Ton coût suit les lots consommés, le plus ancien d’abord. Un budget pris sur le départ du compte (coût inconnu) n’a pas de marge.</span>
          </p>
        </section>
      )}
      <section className="pile">
        <h2>Sorties du compte</h2>
        {r.sorties.length === 0 ? (
          <p className="sous">Aucune sortie.</p>
        ) : (
          <div className="tableau bloc">
            <table>
              <tbody>
                {[...r.sorties].reverse().map((s) => (
                  <tr key={s.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(s.date)}</td>
                    <td>{s.libelle}</td>
                    <td className="num fort">− {m(s.quantite)}</td>
                    <td className="sous">{pris(s.prises)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
