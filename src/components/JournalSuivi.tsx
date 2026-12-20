// Le journal d'une vidéo, d'un visuel ou d'une page (maquette validée le 20/12/2026) : daté, du plus récent au plus ancien,
// avec ce qui a changé et la raison écrite. Toujours de mon côté, jamais côté client.
import { dateFr, jourDe } from '@/lib/calculs'
import { libelleStatutVideo, type EntreeJournal, type StatutVideo } from '@/lib/missions'

const statutEnMots = (s: string) => libelleStatutVideo((['script', 'prete', 'publiee'] as StatutVideo[]).find((x) => x === s) ?? 'script')

function Changement({ avant, apres }: { avant: string; apres: string }) {
  return (
    <ul className="changements">
      <li>
        <span className="valeurs">
          {avant && (
            <span className="barre">
              <span className="hors-ecran">avant : </span>
              {avant}
            </span>
          )}
          {avant && apres && <span aria-hidden="true">→</span>}
          {apres && (
            <span className="fort">
              <span className="hors-ecran">{avant ? 'après : ' : ''}</span>
              {apres}
            </span>
          )}
        </span>
      </li>
    </ul>
  )
}

function Entree({ e }: { e: EntreeJournal }) {
  const titre = {
    ajout: `Ajoutée, ${statutEnMots(e.apres).toLowerCase()}`,
    statut: statutEnMots(e.apres),
    date: 'Date prévue changée',
    report: 'Reportée',
    reattribution: `Réattribuée vers ${e.apres}`,
    arrivee: `Réattribuée depuis ${e.avant}`,
    annulation: 'Annulée',
    commentaire: 'Commentaire',
  }[e.quoi]
  return (
    <>
      <span className="fort">{titre}</span>
      {(e.quoi === 'date' || e.quoi === 'report') && <Changement avant={dateFr(e.avant)} apres={dateFr(e.apres)} />}
      {e.texte && e.quoi !== 'ajout' && e.quoi !== 'statut' && e.quoi !== 'date' && <blockquote className="citation">« {e.texte} »</blockquote>}
    </>
  )
}

// attente : ce qui est prévu et pas encore fait (« Publication prévue »), en tête, avec sa date.
export function ListeJournal({ entrees, attente }: { entrees: EntreeJournal[]; attente?: { date: string; titre: string } | null }) {
  return (
    <div className="sv-defile">
      <ol className="historique">
        {attente && (
          <li className="attente">
            <span className="point" aria-hidden="true" />
            <div className="pile" style={{ gap: 4, minWidth: 0 }}>
              <span className="petit chiffres">{dateFr(attente.date)}</span>
              <span className="fort titre-attente">{attente.titre}</span>
            </div>
          </li>
        )}
        {entrees.map((e) => (
          <li key={e.id}>
            <span className="point" aria-hidden="true" />
            <div className="pile" style={{ gap: 4, minWidth: 0 }}>
              <span className="petit chiffres">{dateFr(jourDe(e.le))}</span>
              <Entree e={e} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
