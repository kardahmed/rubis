// Les vidéos de la page partagée avec le monteur (proposition validée le 31/12/2026) : pour chacune, son format, où elle
// en est, et sa vidéo finale à déposer. Une vidéo annulée ou partie dans un autre projet reste dans la liste, marquée.
import { DeposerVideoMonteur } from './DepotMonteur'
import { EtatVideo } from './Projets'
import type { Video } from '@/lib/missions'

// « ouvert » : le dépôt est possible (Drive connecté chez moi). « prend » : cette vidéo attend encore sa vidéo finale.
export function TableMonteur({ videos, jeton, ouvert, prend }: { videos: Video[]; jeton: string; ouvert: boolean; prend: (v: Video) => boolean }) {
  if (!videos.length)
    return (
      <p className="sous" style={{ margin: 0 }}>
        Aucune vidéo pour l’instant.
      </p>
    )
  return (
    <div className="tableau bloc pj-defile" style={{ margin: 0 }}>
      <table>
        <thead>
          <tr>
            <th scope="col" style={{ width: 44 }}>
              N°
            </th>
            <th scope="col">Vidéo</th>
            <th scope="col">Format</th>
            <th scope="col">Statut</th>
            <th scope="col">Vidéo finale, MP4 ou MOV, 300 Mo au plus</th>
          </tr>
        </thead>
        <tbody>
          {videos.map((v, i) => (
            <tr key={v.id} className={v.suivi ? 'sv-ligne-suivie' : undefined}>
              <td>{i + 1}</td>
              <td>
                <span className={v.suivi === 'annulee' ? 'fort barre' : 'fort'}>{v.titre}</span>
              </td>
              <td>{[v.format, v.duree ? `${v.duree} s` : ''].filter(Boolean).join(', ') || <span className="sous">—</span>}</td>
              <td>
                <span className="ligne" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <EtatVideo v={v} client />
                </span>
              </td>
              <td>{v.suivi ? <span className="sous">—</span> : <DeposerVideoMonteur jeton={jeton} video={v.id} format={v.format} fichier={v.fichier} ouvert={ouvert && prend(v)} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
