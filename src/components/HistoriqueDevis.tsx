import { dateFr, jourDe } from '@/lib/calculs'
import { da } from '@/lib/format'
import type { Changement, EntreeHistorique } from '@/lib/versions'
import { Icone } from './ui'

const HEURE = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit' })

// « 07/12/2026 à 09:15 », ou le jour seul quand l'heure n'est pas connue.
const quandTexte = (e: EntreeHistorique) =>
  e.sansHeure ? dateFr(e.jour ?? jourDe(e.quand)) : `${dateFr(jourDe(e.quand))} à ${HEURE.format(new Date(e.quand))}`

function Changements({ liste }: { liste: Changement[] }) {
  return (
    <ul className="changements">
      {liste.map((c, i) => (
        <li key={i}>
          <span>{c.quoi}</span>
          {(c.avant || c.apres) && (
            <span className="valeurs">
              {c.avant && (
                <span className="barre">
                  <span className="hors-ecran">avant : </span>
                  {c.avant}
                </span>
              )}
              {c.avant && c.apres && <span aria-hidden="true">→</span>}
              {c.apres && (
                <span className="fort">
                  <span className="hors-ecran">{c.avant ? 'après : ' : ''}</span>
                  {c.apres}
                </span>
              )}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

function Contenu({ e, devisId }: { e: EntreeHistorique; devisId: string }) {
  if (e.type === 'cree') return <span className="fort">Devis créé</span>
  if (e.type === 'envoye')
    return (
      <>
        <span className="fort">Version {e.version} envoyée</span>
        {e.changements.length > 0 ? (
          <Changements liste={e.changements} />
        ) : (
          e.total !== null && (
            <span className="petit-texte">
              Total&nbsp;: <span className="fort">{da(e.total)}</span>
            </span>
          )
        )}
        <a href={`/devis/${devisId}/pdf?version=${e.version}`} target="_blank" rel="noreferrer" className="lien-pdf">
          <Icone nom="telecharger" taille={16} />
          PDF de la version {e.version}
        </a>
      </>
    )
  if (e.type === 'negociation')
    return (
      <>
        <span className="fort">Le client négocie</span>
        {e.demande && <blockquote className="citation">« {e.demande} »</blockquote>}
        {e.montant !== null && (
          <span className="petit-texte">
            Proposé&nbsp;: <span className="fort">{da(e.montant)}</span>
          </span>
        )}
      </>
    )
  return (
    <>
      <span className="fort">{e.type === 'accepte' ? 'Accepté' : 'Refusé'}</span>
      {e.version !== null && (
        <span className="petit-texte">
          Version {e.version}
          {e.type === 'accepte' && e.total !== null ? `, à ${da(e.total)}` : ''}.
        </span>
      )}
    </>
  )
}

// Carte « Historique » d'un devis, du plus ancien au plus récent. Elle ne s'efface jamais.
// `attente` : la version en préparation, pas encore envoyée, avec ce qui a changé depuis la dernière.
export function HistoriqueDevis({ devisId, entrees, attente }: { devisId: string; entrees: EntreeHistorique[]; attente?: { numero: number; changements: Changement[] } | null }) {
  if (!entrees.length && !attente) return null
  return (
    <div className="pile carte">
      <h2>Historique</h2>
      <ol className="historique">
        {entrees.map((e) => (
          <li key={e.id}>
            <span className="point" aria-hidden="true" />
            <div className="pile" style={{ gap: 4, minWidth: 0 }}>
              <span className="petit chiffres">{quandTexte(e)}</span>
              <Contenu e={e} devisId={devisId} />
            </div>
          </li>
        ))}
        {attente && (
          <li className="attente">
            <span className="point" aria-hidden="true" />
            <div className="pile" style={{ gap: 4, minWidth: 0 }}>
              <span className="fort titre-attente">Version {attente.numero} en préparation</span>
              <span className="petit-texte">Pas encore envoyée. Changements depuis la version {attente.numero - 1}&nbsp;:</span>
              <Changements liste={attente.changements} />
            </div>
          </li>
        )}
      </ol>
    </div>
  )
}
