import { Pastille } from './pastilles'
import { dateFr, jourDe } from '@/lib/calculs'
import { etiquette, libelleChangement, valeurLue, type DemandePlan, type LigneHistorique } from '@/lib/demandes-plan'

// L'historique détaillé d'un plan média d'agence (écran 23) : date, qui, changement, avant, après.
// Mes lignes privées (compte pub, coût, vrai budget) ne s'affichent que de mon côté, avec la colonne « Vu par l'agence ».

const heure = (instant: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit' }).format(new Date(instant))

// Les lignes écrites, puis celles des demandes de l'agence (« Demande : budget de Prospects »), de la plus récente à la plus ancienne.
export function lignesHistorique(lignes: LigneHistorique[], demandes: DemandePlan[], campagnes: { id: string; objectif: string; ordre: number }[]): LigneHistorique[] {
  const nom = (id: string) => {
    const c = campagnes.find((x) => x.id === id)
    return c ? etiquette(c, campagnes) : 'une campagne'
  }
  const deDemandes: LigneHistorique[] = demandes.flatMap((d) =>
    d.changements.map((c, i) => ({
      id: `${d.id}-${i}`,
      qui: 'agence' as const,
      quoi: `Demande : ${libelleChangement(c.quoi, nom(c.campagne_id))}`,
      avant: c.avant === null ? null : String(c.avant),
      apres: c.apres === null ? null : String(c.apres),
      note: i === 0 && d.justificatif ? `Justificatif : ${d.justificatif}` : i === 0 && d.message ? d.message : '',
      le: d.le,
      attente: d.etat === 'envoyee',
    })),
  )
  return [...lignes, ...deDemandes].sort((a, b) => (a.le < b.le ? 1 : a.le > b.le ? -1 : 0))
}

export function HistoriquePlan({ lignes, qui, avecVu = false }: { lignes: LigneHistorique[]; qui: { ahmad: string; agence: string }; avecVu?: boolean }) {
  if (lignes.length === 0) return <p className="sous">Aucune modification pour l’instant.</p>
  return (
    <div className="tableau bloc">
      <table style={{ minWidth: avecVu ? 1000 : 900 }}>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Qui</th>
            <th scope="col">Changement</th>
            <th scope="col" className="num">
              Avant
            </th>
            <th scope="col" className="num">
              Après
            </th>
            {avecVu && <th scope="col">Vu par l’agence</th>}
          </tr>
        </thead>
        <tbody>
          {lignes.map((e) => (
            <tr key={e.id}>
              <td style={{ whiteSpace: 'nowrap' }}>{e.le ? `${dateFr(jourDe(e.le))} à ${heure(e.le)}` : '—'}</td>
              <td>{e.qui === 'ahmad' ? qui.ahmad : qui.agence}</td>
              <td>
                <div className="deux-lignes">
                  <span className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <span className="fort">{e.quoi}</span>
                    {e.attente && (
                      <Pastille genre="attention" icone="horloge">
                        En attente
                      </Pastille>
                    )}
                  </span>
                  {e.note && <span className="petit">{e.note}</span>}
                </div>
              </td>
              <td className="num" style={{ overflowWrap: 'anywhere' }}>
                {valeurLue(e.avant)}
              </td>
              <td className="num" style={{ overflowWrap: 'anywhere' }}>
                {valeurLue(e.apres)}
              </td>
              {avecVu && (
                <td>
                  {e.prive ? (
                    <Pastille genre="discret" icone="croix">
                      Non, toi seul
                    </Pastille>
                  ) : (
                    <Pastille genre="ok" icone="coche">
                      Oui
                    </Pastille>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
