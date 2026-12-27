import { da, nombre } from '@/lib/format'
import { vueAnalyse, type TexteAnalyse } from '@/lib/rapport-analyse-base'
import { Tuiles } from './ui'

// L'analyse et les recommandations validées, telles que le client les lit (maquette validée le 27/12/2026) : dans le lien de
// son rapport et dans l'aperçu de l'onglet « Rapport ». « periode » : écrite quand l'analyse ne couvre pas toute la période
// du rapport (une analyse validée hier, sur un rapport « depuis le début » lu aujourd'hui).
export function VueAnalyseRapport({ texte, periode }: { texte: TexteAnalyse; periode?: string }) {
  const v = vueAnalyse(texte)
  const resultats = texte.cout_moyen?.resultats
  return (
    <>
      {v.parties.length > 0 && (
        <section className="pile ra-section">
          <div className="deux-lignes" style={{ gap: 2 }}>
            <h2>Analyse de vos campagnes</h2>
            {periode && <span className="sous">{periode}</span>}
          </div>
          {v.tuiles.length > 0 && <Tuiles chiffres={v.tuiles} />}
          <div className="ra-parties">
            {v.parties.map((p) => (
              <div key={p.cle} className="ra-partie">
                <span className="ra-nom">{p.nom}</span>
                <b>{p.titre}</b>
                {p.detail && <p>{p.detail}</p>}
              </div>
            ))}
          </div>
        </section>
      )}
      {(v.recos.length > 0 || v.audiences.length > 0) && (
        <section className="pile ra-section">
          <h2>Nos recommandations</h2>
          {v.tuilesRecos.length > 0 && <Tuiles chiffres={v.tuilesRecos} />}
          {v.recos.length > 0 && (
            <ol className="ra-recos">
              {v.recos.map((r, i) => (
                <li key={i}>
                  <span className="ra-num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <div>
                    <b>{r.titre}</b>
                    {r.pourquoi && <p>{r.pourquoi}</p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
          {v.audiences.length > 0 && (
            <div className="pile" style={{ gap: 8 }}>
              <h3>{v.audiences.length > 1 ? `Les ${v.audiences.length} audiences à tester` : 'L’audience à tester'}</h3>
              <div className="tableau bloc">
                <table style={{ minWidth: 560 }}>
                  <thead>
                    <tr>
                      <th scope="col">Audience à tester</th>
                      <th scope="col">Plateforme</th>
                      <th scope="col" className="num">
                        Budget
                      </th>
                      <th scope="col" className="num">
                        {v.tuilesRecos[1]?.label ?? 'Résultats attendus'}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.audiences.map((a, i) => (
                      <tr key={i}>
                        <td className="fort">{a.nom}</td>
                        <td>{a.plateforme}</td>
                        <td className="num">{da(a.budget)}</td>
                        <td className="num fort">{a.attendus === null ? '—' : `≈\u00a0${nombre(a.attendus)}`}</td>
                      </tr>
                    ))}
                    {v.audiences.length > 1 && (
                      <tr className="total">
                        <td className="fort">Total</td>
                        <td />
                        <td className="num fort">{da(v.total)}</td>
                        <td className="num fort">{v.totalAttendus === null ? '—' : `≈\u00a0${nombre(v.totalAttendus)}`}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {resultats && <span className="sous">Le test donne le vrai coût de ces {resultats}.</span>}
            </div>
          )}
        </section>
      )}
    </>
  )
}
