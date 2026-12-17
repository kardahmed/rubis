import Link from 'next/link'
import { dateFr } from '@/lib/calculs'
import type { Rythmes } from '@/lib/donnees-rythme'
import { nombre, usd } from '@/lib/format'
import { ETATS_RYTHME, direDans, joursEntre, phraseAlerte } from '@/lib/rythme'
import { Icone } from './ui'

// Rythme des budgets (ligne 6, maquette validée le 15/12/2026) : pour chaque budget ouvert, ce qui reste, et la date où
// il sera fini au rythme des 7 derniers jours. L'alerte sert à demander le bon de commande suivant à temps.

// « 18/12 » dans l'année, « 07/01/2027 » au-delà.
const jourCourt = (d: string, jour: string) => (d.slice(0, 4) === jour.slice(0, 4) ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : dateFr(d))

export function RythmeBudgets({ rythmes, jour }: { rythmes: Rythmes; jour: string }) {
  const { lignes, seuil } = rythmes
  const alerte = phraseAlerte(lignes.map((l) => l.r.etat), seuil)
  return (
    <section className="bloc rythme">
      <div className="rythme-tete">
        <h2>Rythme des budgets</h2>
        <p className="sous">Pour chaque bon de commande ouvert : ce qui reste, et la date où il sera fini au rythme des 7 derniers jours.</p>
      </div>
      {alerte && (
        <div className="rythme-alerte" role="status">
          <Icone nom="horloge" taille={16} />
          <span>{alerte}.</span>
        </div>
      )}
      {lignes.length === 0 ? (
        <p className="sous rythme-vide">Aucun bon de commande ouvert pour l’instant. Le rythme s’affiche ici dès qu’un budget est ouvert.</p>
      ) : (
        <div className="tableau">
          <table>
            <thead>
              <tr>
                <th scope="col">Client et bon de commande</th>
                <th scope="col" className="num">
                  Budget pub
                </th>
                <th scope="col">Dépensé</th>
                <th scope="col" className="num">
                  Reste
                </th>
                <th scope="col" className="num">
                  Rythme
                </th>
                <th scope="col">Fin prévue</th>
                <th scope="col">État</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map(({ id, client_id, client, bc, budget, depense, r }) => {
                const [ton, dit] = ETATS_RYTHME[r.etat]
                return (
                  <tr key={id}>
                    <td>
                      <Link href={`/clients/${client_id}/budgets/${id}`} className="deux-lignes">
                        <b>{client}</b>
                        <span className="petit">{bc}</span>
                      </Link>
                    </td>
                    <td className="num">{usd(budget)}</td>
                    <td>
                      <div className="rythme-depense">
                        <span>
                          <b>{usd(depense)}</b>
                          <span className="sous">{nombre(r.pct)} %</span>
                        </span>
                        <div className={`rythme-jauge ${r.etat}`} role="img" aria-label={`${r.pct} % du budget dépensé`}>
                          <i style={{ width: `${Math.min(Math.max(r.pct, 0), 100)}%` }} />
                        </div>
                      </div>
                    </td>
                    <td className="num">
                      <b>{r.reste < 0 ? `− ${usd(-r.reste)}` : usd(r.reste)}</b>
                    </td>
                    <td className="num">{r.parJour > 0 ? `${usd(r.parJour)} par jour` : '0 $ par jour'}</td>
                    <td>
                      <div className="deux-lignes">
                        {r.etat === 'depasse' || r.etat === 'fini' ? (
                          <>
                            <b>{r.finiLe ? `Fini le ${jourCourt(r.finiLe, jour)}` : 'Fini'}</b>
                            <span className="petit">{r.finiLe ? direDans(joursEntre(jour, r.finiLe)) : 'depuis plus de 60 jours'}</span>
                          </>
                        ) : r.etat === 'arret' ? (
                          <>
                            <b>Pas de date</b>
                            <span className="petit">{r.sansDepense === null ? 'rien dépensé' : r.sansDepense <= 1 ? 'rien dépensé hier' : `rien dépensé depuis ${r.sansDepense} jours`}</span>
                          </>
                        ) : (
                          <>
                            <b>{jourCourt(r.fin!, jour)}</b>
                            <span className="petit">{direDans(r.dans!)}</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className={`creatif-badge ${ton}`}>{dit}</span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="petit rythme-note">
        L’alerte part {seuil} jour{seuil > 1 ? 's' : ''} avant la fin (réglable dans Mes informations) : tu demandes le bon de commande suivant avant la coupure. Elle est aussi dans le point du matin de Nigrou. Rien ne s’arrête tout seul : c’est toi qui arrêtes une campagne, donc un budget peut être dépassé.
      </p>
    </section>
  )
}
