import { dateFr, jourDe } from '@/lib/calculs'
import { Pastille } from './pastilles'
import { LienBouton } from './ui'

// Une personne de l'équipe d'une agence : son nom, son adresse, ses clients confiés et sa connexion.
export type PersonneEquipe = { id?: string; nom: string; email: string; invite_le: string; connecte_le: string | null; clients: number }

// L'équipe d'une agence (maquette validée le 27/12/2026) : le propriétaire, puis ses project managers. Le même tableau dans son
// espace (« base » : /espace/equipe) et sur sa fiche dans Rubis (« base » : /clients/<agence>/equipe).
export function TableEquipe({ proprietaire, membres, base }: { proprietaire: PersonneEquipe; membres: PersonneEquipe[]; base: string }) {
  const lignes = [{ ...proprietaire, role: 'proprietaire' as const }, ...membres.map((m) => ({ ...m, role: 'pm' as const }))]
  return (
    <div className="tableau bloc">
      <table style={{ minWidth: 820 }}>
        <thead>
          <tr>
            <th scope="col">Membre</th>
            <th scope="col">Rôle</th>
            <th scope="col" className="num">
              Clients confiés
            </th>
            <th scope="col">Connexion</th>
            <th scope="col" aria-label="Renvoyer ou retirer" />
          </tr>
        </thead>
        <tbody>
          {lignes.map((p) => (
            <tr key={p.id ?? 'proprietaire'}>
              <td>
                <div className="deux-lignes">
                  <span className="fort">{p.nom}</span>
                  <span className="petit">{p.email}</span>
                </div>
              </td>
              <td>
                {p.role === 'proprietaire' ? (
                  <Pastille genre="neutre" icone="coche">
                    Propriétaire
                  </Pastille>
                ) : (
                  <span className="pj-puce-info">Project manager</span>
                )}
              </td>
              <td className="num">{p.clients}</td>
              <td>{p.connecte_le ? `Le ${dateFr(jourDe(p.connecte_le))}` : <span className="sous">Invitation envoyée le {dateFr(jourDe(p.invite_le))}</span>}</td>
              <td>
                {p.role === 'pm' && p.id && (
                  <div className="ligne" style={{ gap: 8, justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                    {!p.connecte_le && (
                      <LienBouton href={`${base}/inviter?membre=${p.id}`} icone="envoi">
                        Renvoyer l’invitation
                      </LienBouton>
                    )}
                    <LienBouton href={`${base}/retirer?membre=${p.id}`} icone="corbeille">
                      Retirer
                    </LienBouton>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
