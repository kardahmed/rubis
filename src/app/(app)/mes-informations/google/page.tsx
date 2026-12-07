import type { Metadata } from 'next'
import { Copier } from '@/components/Copier'
import { Pastille } from '@/components/pastilles'
import { Entete, Icone, Message, classeBouton } from '@/components/ui'
import { dateFr, jourDe } from '@/lib/calculs'
import { NOM_PARENT, adresseRetourGoogle, lireConnexionGoogle } from '@/lib/donnees-drive'
import { lienDossierDrive } from '@/lib/google-api'
import { googlePret } from '@/lib/google-cle'
import { adminPret } from '@/lib/supabase/admin'
import { utilisateur } from '@/lib/supabase/server'
import { creerDossiersManquants, deconnecterGoogle } from './actions'

export const metadata: Metadata = { title: 'Google Drive' }

const MESSAGES: Record<string, { genre: 'ok' | 'erreur'; texte: string }> = {
  ok: { genre: 'ok', texte: `Google Drive est connecté. Le dossier « ${NOM_PARENT} » est prêt dans ton Drive.` },
  deconnecte: { genre: 'ok', texte: 'Google Drive est déconnecté. Les dossiers restent dans ton Drive.' },
  dossiers: { genre: 'ok', texte: 'Les dossiers manquants sont créés et partagés avec tes clients.' },
  dossiers_rates: { genre: 'erreur', texte: 'Certains dossiers n’ont pas pu être créés. Le problème est noté plus bas ; réessaie.' },
  refus: { genre: 'erreur', texte: 'La fenêtre de Google a été fermée sans accepter. Rien n’a changé.' },
  expire: { genre: 'erreur', texte: 'La demande a expiré avant le retour de Google. Recommence.' },
  drive: { genre: 'erreur', texte: 'Google n’a pas donné l’accès au Drive. Reconnecte et coche l’accès à Google Drive dans la fenêtre de Google.' },
  durable: { genre: 'erreur', texte: 'Google n’a pas donné d’accès durable. Reconnecte : Rubis redemande la permission.' },
  cle: { genre: 'erreur', texte: 'Il manque la clé de Rubis chez Google. Les étapes sont juste en dessous.' },
  secret: { genre: 'erreur', texte: 'Google refuse la clé de Rubis. Sur Hostinger, recolle GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET, puis reconnecte.' },
  erreur: { genre: 'erreur', texte: 'Ça n’a pas abouti. Réessaie.' },
}

function CleAbsente({ adresse }: { adresse: string }) {
  return (
    <section className="pile">
      <h2>Rubis n’a pas encore sa clé chez Google</h2>
      <p className="sous">Elle se crée une seule fois, avec ton compte Google.</p>
      <ol className="pile" style={{ gap: 14, margin: 0, paddingLeft: 22 }}>
        <li>
          <span className="fort">Dans Google Cloud, crée le projet « Rubis » et active « Google Drive API ».</span>
          <span style={{ display: 'block', marginTop: 8 }}>
            <a href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noreferrer" className={classeBouton('secondaire')}>
              Ouvrir Google Cloud
            </a>
          </span>
        </li>
        <li>
          <span className="fort">Écran de consentement : « Externe », puis « Publier l’application ».</span>
          <span className="sous" style={{ display: 'block' }}>
            Publiée, la connexion ne s’arrête pas au bout de 7 jours. Google affichera « application non validée » : c’est normal, c’est ton application.
          </span>
        </li>
        <li>
          <span className="fort">Identifiants : un « ID client OAuth », type « Application Web », avec cette adresse de redirection :</span>
          <span className="ligne" style={{ gap: 10, marginTop: 4 }}>
            <span className="fort" style={{ overflowWrap: 'anywhere' }}>
              {adresse}
            </span>
            <span style={{ display: 'inline-flex' }}>
              <Copier texte={adresse} label="Copier" />
            </span>
          </span>
        </li>
        <li>
          <span className="fort">Sur Hostinger, ajoute deux variables d’environnement au site, puis redéploie.</span>
          <span className="sous" style={{ display: 'block' }}>
            GOOGLE_CLIENT_ID : l’ID client. GOOGLE_CLIENT_SECRET : le code secret. Elles ne s’écrivent nulle part ailleurs.
          </span>
        </li>
      </ol>
    </section>
  )
}

export default async function Google({ searchParams }: { searchParams: Promise<{ etat?: string }> }) {
  const { supabase, id } = await utilisateur()
  const [{ etat }, adresse, connexion, clients] = await Promise.all([
    searchParams,
    adresseRetourGoogle(),
    id ? lireConnexionGoogle(id) : null,
    supabase.from('clients').select('id, drive_dossier_id, drive_erreur'),
  ])
  const liste = (clients.data ?? []) as { id: string; drive_dossier_id: string | null; drive_erreur: string }[]
  const sans = liste.filter((c) => !c.drive_dossier_id).length
  const message = etat ? MESSAGES[etat] : undefined
  const pret = googlePret() && adminPret()
  return (
    <>
      <Entete retour={{ href: '/mes-informations', label: 'Mes informations' }} titre="Google Drive" sous="Le dossier de chaque client dans ton Drive : il y téléverse ses créatifs depuis Rubis, et Rubis les relit pour Meta." />
      {message && <Message genre={message.genre}>{message.texte}</Message>}
      {!pret ? (
        <CleAbsente adresse={adresse} />
      ) : !connexion ? (
        <section className="pile">
          <h2>Connecter ton Drive</h2>
          <p className="sous">
            Rubis crée le dossier « {NOM_PARENT} » dans ton Drive, puis un dossier par client, partagé avec lui seul. Tes clients téléversent leurs vidéos et leurs images depuis leur espace : rien n’est rendu public.
          </p>
          <form method="get" action="/api/google/connexion">
            <button type="submit" className={classeBouton('principal')}>
              <Icone nom="dossier" />
              Connecter Google Drive
            </button>
          </form>
        </section>
      ) : (
        <>
          <section className="pile">
            <div className="ligne entre">
              <h2>Connexion</h2>
              <div className="ligne">
                <form method="get" action="/api/google/connexion">
                  <button type="submit" className={classeBouton('secondaire')}>
                    <Icone nom="cycle" />
                    Reconnecter
                  </button>
                </form>
                <form action={deconnecterGoogle}>
                  <button type="submit" className={classeBouton('nu')}>
                    Déconnecter
                  </button>
                </form>
              </div>
            </div>
            <div className="bloc" style={{ padding: 20 }}>
              <dl className="coordonnees">
                <div>
                  <dt>État</dt>
                  <dd className="ligne" style={{ gap: 10 }}>
                    <Pastille genre="ok" icone="coche">
                      Connecté
                    </Pastille>
                    <span>
                      avec {connexion.email || connexion.nom}, le {dateFr(jourDe(connexion.connecte_le))}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>Dossier des clients</dt>
                  <dd>
                    {connexion.dossier_parent_id ? (
                      <a href={lienDossierDrive(connexion.dossier_parent_id)} target="_blank" rel="noreferrer" className="lien fort">
                        {NOM_PARENT}
                      </a>
                    ) : (
                      <span className="sous">Se crée au premier dossier client</span>
                    )}
                  </dd>
                </div>
                {connexion.erreur && (
                  <div>
                    <dt>Dernier problème</dt>
                    <dd>
                      <span>{connexion.erreur}</span>
                      {connexion.erreur_le && (
                        <span className="sous petit" style={{ display: 'block' }}>
                          le {dateFr(jourDe(connexion.erreur_le))}
                        </span>
                      )}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </section>
          <section className="pile">
            <h2>Dossiers des clients</h2>
            <p className="sous">
              Un nouveau client a son dossier dès sa création, partagé avec l’email de sa fiche (ou de son espace). Les clients d’une agence ont le leur dans celui de l’agence. Pour un client qui a déjà un dossier, relie-le depuis sa
              fiche.
            </p>
            {sans === 0 ? (
              <p className="sous">Tous tes clients ont leur dossier.</p>
            ) : (
              <form action={creerDossiersManquants} className="ligne" style={{ gap: 12 }}>
                <span>
                  {sans} client{sans > 1 ? 's' : ''} sans dossier
                </span>
                <button type="submit" className={classeBouton('secondaire')}>
                  <Icone nom="dossier" />
                  Créer les dossiers manquants
                </button>
              </form>
            )}
          </section>
        </>
      )}
    </>
  )
}
