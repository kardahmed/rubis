import { BoutonDemanderBudget } from './BoutonDemanderBudget'
import { Pastille } from './pastilles'
import { Tuiles } from './ui'
import { dateFr } from '@/lib/calculs'
import { vueRecommandation, type Recommandation } from '@/lib/recommandation'

// La recommandation de sa dernière analyse validée, sur sa page Ads (proposition validée par Ahmad le 27/12/2026) : les
// audiences à tester, le budget proposé, les résultats attendus, et « Demander ce budget ». Une fois demandé : la date.
export function RecommandationEspace({ reco, demandeLe }: { reco: Recommandation; demandeLe: string | null }) {
  const v = vueRecommandation(reco)
  return (
    <section className="bloc" style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="carte-tete">
        <h2>Recommandation</h2>
        <Pastille genre="discret" icone="calendrier">
          Analyse du {dateFr(reco.valideLe)}
        </Pastille>
      </div>
      <p className="fort" style={{ margin: 0, fontSize: 16 }}>
        {v.phrase}
      </p>
      <Tuiles chiffres={v.chiffres} />
      <div className="ligne" style={{ gap: 10 }}>
        {demandeLe ? (
          <Pastille genre="ok" icone="coche">
            Budget demandé le {dateFr(demandeLe)}
          </Pastille>
        ) : (
          <BoutonDemanderBudget analyse={reco.analyse} societe={reco.societe.id} />
        )}
      </div>
    </section>
  )
}
