// Le journal d'une vidéo, d'un visuel ou d'une page (maquette validée le 20/12/2026) : daté, du plus récent au plus ancien,
// avec ce qui a changé et la raison écrite. Toujours de mon côté, jamais côté client.
import { dateFr, jourDe } from '@/lib/calculs'
import { STATUTS_PUBLICATION, estStatutVisuel, libelleStatutPublication, libelleStatutVideo, libelleStatutVisuel, type EntreeJournal, type StatutVideo } from '@/lib/missions'

// De quoi parle le journal : une vidéo, une page ou une publication (au féminin), un visuel (au masculin, avec ses propres
// statuts).
export type SujetJournal = 'video' | 'visuel' | 'page' | 'publication'
const statutEnMots = (s: string, sujet: SujetJournal) =>
  sujet === 'visuel'
    ? libelleStatutVisuel(estStatutVisuel(s) ? s : 'afaire')
    : sujet === 'publication'
      ? libelleStatutPublication(STATUTS_PUBLICATION.find(([k]) => k === s)?.[0] ?? 'prete')
      : libelleStatutVideo((['script', 'prete', 'publiee'] as StatutVideo[]).find((x) => x === s) ?? 'script')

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

function Entree({ e, sujet }: { e: EntreeJournal; sujet: SujetJournal }) {
  const f = sujet === 'visuel' ? '' : 'e'
  // Une publication marquée publiée depuis le lien du community manager porte la marque « cm » (22/12/2026).
  const parLeCm = sujet === 'publication' && e.quoi === 'statut' && e.texte === 'cm'
  const titre = {
    ajout: `${sujet === 'publication' ? 'Créée' : `Ajouté${f}`}, ${statutEnMots(e.apres, sujet).toLowerCase()}`,
    statut: parLeCm ? `${statutEnMots(e.apres, sujet)} par le community manager` : statutEnMots(e.apres, sujet),
    date: 'Date prévue changée',
    report: `Reporté${f}`,
    reattribution: `Réattribué${f} vers ${e.apres}`,
    arrivee: `Réattribué${f} depuis ${e.avant}`,
    annulation: `Annulé${f}`,
    commentaire: 'Commentaire',
  }[e.quoi]
  return (
    <>
      <span className="fort">{titre}</span>
      {e.quoi === 'date' && <Changement avant={dateFr(e.avant)} apres={dateFr(e.apres)} />}
      {/* Un report sans date : « Date ouverte » (décidé le 20/12/2026). */}
      {e.quoi === 'report' && <Changement avant={e.avant ? dateFr(e.avant) : 'Date ouverte'} apres={e.apres ? dateFr(e.apres) : 'Date ouverte'} />}
      {/* Un statut porte un texte quand je demande une retouche : ce qu'il faut reprendre (22/12/2026). */}
      {e.texte && !parLeCm && e.quoi !== 'ajout' && e.quoi !== 'date' && <blockquote className="citation">« {e.texte} »</blockquote>}
    </>
  )
}

// attente : ce qui est prévu et pas encore fait (« Publication prévue »), en tête, avec sa date.
export function ListeJournal({ entrees, attente, sujet = 'video' }: { entrees: EntreeJournal[]; attente?: { date: string; titre: string } | null; sujet?: SujetJournal }) {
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
              <Entree e={e} sujet={sujet} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
