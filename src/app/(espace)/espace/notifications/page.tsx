import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ouvrirNotification, toutMarquerLu } from '@/app/(espace)/espace/actions'
import { Entete, Icone, classeBouton } from '@/components/ui'
import { dateFr, jourDe } from '@/lib/calculs'
import { lireMonEspace, lireNotifications } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Notifications' }

const heure = (instant: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit' }).format(new Date(instant))

// Tout ce qui peut être notifié à une agence, par sujet.
const SUJETS: [string, string][] = [
  ['Plan média', 'Votre plan est accepté. Votre plan est refusé, avec le motif. Votre agence modifie votre plan : vous voyez l’ancienne et la nouvelle valeur.'],
  ['Demandes', 'Votre agence répond à une demande de modification, de pause ou d’arrêt. Un refus arrive avec son motif.'],
  ['Campagnes', 'Une campagne est ajoutée, lancée, mise en pause, reprise ou arrêtée.'],
  ['Créatifs', 'Un créatif est validé.'],
  ['Bons de commande', 'Un bon de commande est accepté.'],
  ['Résultats', 'Les résultats sont mis à jour.'],
  ['Accès', 'Un accès est reçu.'],
]

// L'espace d'une agence : ses notifications, ouvertes par la cloche en haut à droite (écran 32).
// Elle n'y lit que ce qu'elle voit déjà : jamais les comptes pub, les coûts ni le vrai budget.
export default async function Notifications({ searchParams }: { searchParams: Promise<{ filtre?: string | string[] }> }) {
  const [espace, { filtre }] = await Promise.all([lireMonEspace(), searchParams])
  if (!espace || espace.client.type !== 'agence') notFound()
  const toutes = await lireNotifications()
  const nonLues = toutes.filter((n) => n.nouvelle)
  const liste = filtre === 'nonlues' ? nonLues : toutes
  return (
    <>
      <Entete
        titre="Notifications"
        sous="Ce qui s’est passé sur vos plans, vos demandes, vos campagnes et vos bons de commande."
        actions={
          nonLues.length > 0 ? (
            <form action={toutMarquerLu}>
              <button type="submit" className={classeBouton()}>
                <Icone nom="coche" />
                Tout marquer comme lu
              </button>
            </form>
          ) : undefined
        }
      />
      <nav className="onglets controle" aria-label="Filtrer les notifications" style={{ alignSelf: 'flex-start' }}>
        <Link href="/espace/notifications" aria-current={filtre !== 'nonlues' ? 'true' : undefined}>
          Toutes
          <span>{toutes.length}</span>
        </Link>
        <Link href="/espace/notifications?filtre=nonlues" aria-current={filtre === 'nonlues' ? 'true' : undefined}>
          Non lues
          <span>{nonLues.length}</span>
        </Link>
      </nav>
      {liste.length === 0 ? (
        <p className="sous">{filtre === 'nonlues' ? 'Aucune notification non lue.' : 'Aucune notification pour l’instant.'}</p>
      ) : (
        <div className="tableau bloc">
          <table style={{ minWidth: 860 }}>
            <thead>
              <tr>
                <th scope="col">Reçue le</th>
                <th scope="col">Notification</th>
                <th scope="col">Client</th>
                <th scope="col" />
              </tr>
            </thead>
            <tbody>
              {liste.map((n) => (
                <tr key={n.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <div className="deux-lignes">
                      <span className="fort">{dateFr(jourDe(n.le))}</span>
                      <span className="petit">{heure(n.le)}</span>
                    </div>
                  </td>
                  <td>
                    <div className="ligne" style={{ alignItems: 'flex-start', gap: 10, flexWrap: 'nowrap' }}>
                      {n.nouvelle ? <span className="point-nouveau" aria-hidden="true" /> : <span aria-hidden="true" style={{ flex: 'none', width: 8 }} />}
                      <div className="deux-lignes" style={{ minWidth: 0 }}>
                        <span style={{ fontWeight: n.nouvelle ? 700 : 600 }}>
                          {n.nouvelle && <span className="visuellement-cache">Non lue : </span>}
                          {n.titre}
                        </span>
                        {n.detail && <span className="petit">{n.detail}</span>}
                      </div>
                    </div>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{n.client ?? '—'}</td>
                  <td>
                    <form action={ouvrirNotification} style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <input type="hidden" name="id" value={n.id} />
                      <button type="submit" className={classeBouton()}>
                        Ouvrir
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <section className="pile">
        <h2>Ce qui vous est notifié</h2>
        <div className="tableau bloc">
          <table style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th scope="col">Sujet</th>
                <th scope="col">Vous êtes prévenu quand</th>
              </tr>
            </thead>
            <tbody>
              {SUJETS.map(([sujet, quand]) => (
                <tr key={sujet}>
                  <td className="fort" style={{ whiteSpace: 'nowrap' }}>
                    {sujet}
                  </td>
                  <td>{quand}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
