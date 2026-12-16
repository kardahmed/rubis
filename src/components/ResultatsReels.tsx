import Link from 'next/link'
import { Fragment } from 'react'
import { da, nombre, usd } from '@/lib/format'
import { resultatMeta } from '@/lib/meta-libelles'
import { coutPar, nomMois, retour, totaliser, type ResultatsReels as Lus } from '@/lib/resultats-reels'

// Résultats réels (ligne 8, maquette validée le 15/12/2026) : ce que la pub a vraiment rapporté au client, mois par mois.
// Le budget consommé est celui du bilan : au prix convenu avec le client.

const jourCourt = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
// « 212 appels », ou « 212 résultats » quand Rubis ne sait pas nommer ce que Meta compte.
const direResultats = (n: number | null, type: string) => {
  if (n === null) return '—'
  const nom = resultatMeta(type)
  return `${nombre(n)} ${/[._]/.test(nom) ? 'résultats' : nom}`
}

export function ResultatsReels({ r, saisir }: { r: Lus; saisir: string }) {
  const t = totaliser(r.mois)
  const parRdv = coutPar(t.consommeSaisi, t.rendez_vous)
  const parVente = coutPar(t.consommeSaisi, t.ventes)
  const pourUn = retour(t.consommeSaisi, t.chiffre_affaires)
  const tuiles: [string, string, string][] = [
    ['Résultats chez Meta', direResultats(t.resultats, t.resultat_type), 'depuis le début'],
    ['Rendez-vous', t.saisis ? nombre(t.rendez_vous) : '—', parRdv === null ? 'à saisir' : `${da(parRdv)} par rendez-vous`],
    ['Ventes', t.saisis ? nombre(t.ventes) : '—', parVente === null ? 'à saisir' : `${da(parVente)} par vente`],
    ['Chiffre d’affaires', t.saisis ? da(t.chiffre_affaires) : '—', pourUn === null ? 'à saisir' : `${nombre(pourUn)} DA pour 1 DA de pub`],
  ]
  return (
    <>
      <div className="reels-tuiles">
        {tuiles.map(([label, valeur, note], i) => (
          <Fragment key={label}>
            {i > 0 && (
              <span className="reels-fleche" aria-hidden="true">
                →
              </span>
            )}
            <div className="reels-tuile">
              <span className="petit">{label}</span>
              <span className="reels-valeur">{valeur}</span>
              <span className="petit">{note}</span>
            </div>
          </Fragment>
        ))}
      </div>
      <section className="bloc reels">
        <div className="rythme-tete">
          <h2>Résultats réels</h2>
          <p className="sous">Ce que la pub a vraiment rapporté au client, mois par mois.</p>
        </div>
        {r.mois.length === 0 ? (
          <p className="sous rythme-vide">Rien pour l’instant : un mois apparaît ici dès que la pub y a dépensé, ou dès que ses résultats sont saisis.</p>
        ) : (
          <div className="tableau">
            <table style={{ minWidth: 1040 }}>
              <thead>
                <tr>
                  <th scope="col">Mois</th>
                  <th scope="col" className="num">
                    Budget consommé
                  </th>
                  <th scope="col" className="num">
                    Résultats Meta
                  </th>
                  <th scope="col" className="num">
                    Rendez-vous
                  </th>
                  <th scope="col" className="num">
                    Ventes
                  </th>
                  <th scope="col" className="num">
                    Chiffre d’affaires
                  </th>
                  <th scope="col" className="num">
                    Coût par vente
                  </th>
                  <th scope="col" className="num">
                    Retour
                  </th>
                  <th scope="col">Saisi par</th>
                </tr>
              </thead>
              <tbody>
                {r.mois.map((m) => {
                  const saisi = m.saisi_le !== null
                  const vente = coutPar(m.consomme, m.ventes)
                  const fois = retour(m.consomme, m.chiffre_affaires)
                  return (
                    <tr key={m.mois}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <b>{nomMois(m.mois)}</b>
                      </td>
                      <td className="num">
                        <div className="deux-lignes" style={{ alignItems: 'flex-end' }}>
                          <span>{da(m.consomme)}</span>
                          {m.dollars !== null && <span className="petit">{usd(m.dollars)} de pub</span>}
                        </div>
                      </td>
                      <td className="num">{direResultats(m.resultats, m.resultat_type)}</td>
                      {saisi ? (
                        <>
                          <td className="num">{nombre(m.rendez_vous ?? 0)}</td>
                          <td className="num">
                            <b>{nombre(m.ventes ?? 0)}</b>
                          </td>
                          <td className="num">{da(m.chiffre_affaires ?? 0)}</td>
                          <td className="num">
                            <b>{vente === null ? '—' : da(vente)}</b>
                          </td>
                          <td className="num">{fois === null ? '—' : `× ${nombre(fois)}`}</td>
                          <td>
                            <Link href={`${saisir}?mois=${m.mois}`} className="petit" style={{ whiteSpace: 'nowrap' }}>
                              {m.saisi_par === 'client' ? 'Le client' : 'Toi'}, le {jourCourt(m.saisi_le!.slice(0, 10))}
                            </Link>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="num">—</td>
                          <td className="num">—</td>
                          <td className="num">—</td>
                          <td className="num">—</td>
                          <td className="num">—</td>
                          <td>
                            <Link href={`${saisir}?mois=${m.mois}`} className="lien-rouge">
                              Saisir
                            </Link>
                          </td>
                        </>
                      )}
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td className="num">{da(t.consomme)}</td>
                  <td className="num">{direResultats(t.resultats, t.resultat_type)}</td>
                  <td className="num">{t.saisis ? nombre(t.rendez_vous) : '—'}</td>
                  <td className="num">{t.saisis ? nombre(t.ventes) : '—'}</td>
                  <td className="num">{t.saisis ? da(t.chiffre_affaires) : '—'}</td>
                  <td className="num">{parVente === null ? '—' : da(parVente)}</td>
                  <td className="num">{pourUn === null ? '—' : `× ${nombre(pourUn)}`}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <p className="petit rythme-note">
          Le budget consommé est celui du bilan : au prix convenu avec le client. Le client peut saisir ses résultats lui-même dans son espace. Il voit le budget consommé, le coût par vente et le retour, jamais tes comptes pub, tes coûts ni ta marge.
        </p>
      </section>
    </>
  )
}
