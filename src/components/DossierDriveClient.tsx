import Link from 'next/link'
import { dossierDuClient } from '@/app/(app)/mes-informations/google/actions'
import { Pastille } from '@/components/pastilles'
import { Champ, Icone, Message, classeBouton } from '@/components/ui'
import { lienDossierDrive } from '@/lib/google-api'
import type { Client } from '@/lib/types'

const MESSAGES: Record<string, { genre: 'ok' | 'erreur'; texte: string }> = {
  ok: { genre: 'ok', texte: 'Le dossier Drive du client est prêt.' },
  lien: { genre: 'erreur', texte: 'Ce lien n’est pas celui d’un dossier de Drive.' },
  introuvable: { genre: 'erreur', texte: 'Ce dossier ne s’ouvre pas avec ton compte Google. Vérifie le lien.' },
  reconnecter: { genre: 'erreur', texte: 'Google a fermé la connexion : reconnecte Google Drive.' },
  cle: { genre: 'erreur', texte: 'Google Drive n’est pas encore connecté.' },
  erreur: { genre: 'erreur', texte: 'Ça n’a pas abouti. Réessaie.' },
}

// Sur la fiche d'un client : son dossier dans mon Drive, où vont les créatifs qu'il téléverse.
export function DossierDriveClient({ client, connecte, etat }: { client: Client; connecte: boolean; etat?: string }) {
  const message = etat ? MESSAGES[etat] : undefined
  return (
    <section className="pile">
      <h2>Dossier Drive</h2>
      {message && <Message genre={message.genre}>{message.texte}</Message>}
      {!connecte ? (
        <p className="sous">
          Connecte Google Drive dans{' '}
          <Link href="/mes-informations/google" className="lien">
            Mes informations
          </Link>{' '}
          : chaque client aura son dossier, et téléversera ses créatifs depuis Rubis.
        </p>
      ) : client.drive_dossier_id ? (
        <dl className="coordonnees">
          <div>
            <dt>Dossier</dt>
            <dd>
              <a href={lienDossierDrive(client.drive_dossier_id)} target="_blank" rel="noreferrer" className="lien fort">
                Ouvrir dans Drive
              </a>
            </dd>
          </div>
          {!client.agence_id && (
            <div>
              <dt>Partagé avec</dt>
              <dd className="ligne" style={{ gap: 10 }}>
                {client.drive_partage ? (
                  <Pastille genre="ok" icone="coche">
                    {client.drive_partage}
                  </Pastille>
                ) : (
                  <span className="sous">Personne pour l’instant : ajoute l’email du client sur sa fiche ou invite-le dans son espace.</span>
                )}
                {client.drive_erreur && <span className="sous petit">{client.drive_erreur}</span>}
              </dd>
            </div>
          )}
        </dl>
      ) : (
        <div className="pile" style={{ gap: 14 }}>
          <p className="sous">Ce client n’a pas encore de dossier.</p>
          <form action={dossierDuClient}>
            <input type="hidden" name="client" value={client.id} />
            <button type="submit" className={classeBouton('secondaire')}>
              <Icone nom="dossier" />
              Créer son dossier
            </button>
          </form>
          <form action={dossierDuClient} className="ligne" style={{ gap: 12, alignItems: 'flex-end' }}>
            <input type="hidden" name="client" value={client.id} />
            <div style={{ flex: '1 1 320px' }}>
              <Champ id="lien" label="Ou relie le dossier qu’il a déjà" type="url" placeholder="https://drive.google.com/drive/folders/…" maxLength={500} required />
            </div>
            <button type="submit" className={classeBouton('secondaire')}>
              Relier ce dossier
            </button>
          </form>
        </div>
      )}
    </section>
  )
}
