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

const HEURE = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit' })

// L'envoi d'une publication (maquette validée le 31/12/2026) se lit dans les marques de son journal : « auto <jour>
// <heure> » (programmée en automatique), « main » (repassée à la main), « rubis » (publiée par Rubis), et le statut
// « echec » avec la raison donnée par Meta.
function envoiEnMots(e: EntreeJournal): { titre: string; raison: string } | null {
  if (e.quoi !== 'statut') return null
  const auto = e.texte.match(/^auto (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/)
  if (auto) return { titre: `Programmée pour le ${dateFr(auto[1])} à ${auto[2]}, envoi automatique`, raison: '' }
  if (e.texte === 'main') return { titre: `${e.apres === 'programmee' ? 'Programmée' : 'Prête'}, envoi à la main`, raison: '' }
  if (e.apres === 'publiee' && e.texte === 'rubis') return { titre: `Publiée par Rubis à ${HEURE.format(new Date(e.le))}`, raison: '' }
  if (e.apres === 'echec') return { titre: `Échec de l’envoi à ${HEURE.format(new Date(e.le))}`, raison: e.texte }
  return null
}

const FICHIER_EN_MOTS: Record<string, string> = {
  monteur: 'Vidéo finale déposée par le monteur',
  depot: 'Vidéo finale déposée',
  remplace: 'Vidéo finale remplacée',
  retrait: 'Vidéo finale retirée',
}

function Entree({ e, sujet }: { e: EntreeJournal; sujet: SujetJournal }) {
  const f = sujet === 'visuel' ? '' : 'e'
  // Une publication marquée publiée depuis le lien du community manager porte la marque « cm » (22/12/2026).
  const parLeCm = sujet === 'publication' && e.quoi === 'statut' && e.texte === 'cm'
  const envoi = sujet === 'publication' ? envoiEnMots(e) : null
  if (envoi)
    return (
      <>
        <span className="fort">{envoi.titre}</span>
        {envoi.raison && <blockquote className="citation">« {envoi.raison} »</blockquote>}
      </>
    )
  // La vidéo finale déposée par le monteur, depuis son lien, ou par moi, remplacée ou retirée (31/12/2026).
  const fichier = sujet === 'video' && e.quoi === 'statut' && e.avant === e.apres ? FICHIER_EN_MOTS[e.texte] : undefined
  if (fichier) return <span className="fort">{fichier}</span>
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
