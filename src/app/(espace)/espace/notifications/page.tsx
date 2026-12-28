import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ouvrirEvenement, ouvrirNotification, toutMarquerEvenementsLus, toutMarquerLu } from '@/app/(espace)/espace/actions'
import { Entete, Icone, classeBouton, type NomIcone } from '@/components/ui'
import { trouverObjectif } from '@/lib/ads'
import { ajouterJours, dateFr, jourDe } from '@/lib/calculs'
import { lireMesEvenements, lireMonEspace, lireNotifications, societesDeLEspace, type EvenementClient } from '@/lib/espace-client'
import { da, nombre } from '@/lib/format'
import { direPeriode } from '@/lib/rapport'
import { cheminEspace } from '@/lib/vue-client'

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

// Une notification de son espace, en clair : son icône, son titre et sa ligne de détail (maquette validée le 21/12/2026).
const ICONE_EVENEMENT: Record<EvenementClient['genre'], NomIcone> = { livrable: 'dossier', facture: 'facture', paiement: 'portefeuille', abonnement: 'cycle', resultats: 'megaphone', analyse: 'info' }
function texteEvenement(e: EvenementClient, groupe: boolean): { titre: string; detail: string } {
  const societe = groupe && e.societe ? `${e.societe}, ` : ''
  const montant = e.montant === null ? '' : da(e.montant)
  switch (e.genre) {
    case 'livrable':
      return { titre: `Livrable publié : ${e.titre}`, detail: e.detail ?? '' }
    case 'facture':
      return { titre: `Nouvelle facture : ${e.titre}`, detail: `${societe}${montant}` }
    case 'paiement':
      return { titre: 'Paiement reçu', detail: `${e.titre}, ${montant}` }
    case 'abonnement':
      return { titre: `Abonnement à renouveler : ${e.titre}`, detail: `${societe}échéance le ${dateFr(ajouterJours(e.le, 30))}` }
    case 'resultats':
      return { titre: 'Résultats mis à jour', detail: `${e.titre} : ${nombre(e.montant ?? 0)} ${trouverObjectif(e.titre)?.resultats ?? 'résultats'}` }
    case 'analyse': {
      // L'analyse validée de ses campagnes (proposition validée le 27/12/2026) : sa période, en clair.
      const au = /^\d{4}-\d{2}-\d{2}$/.test(e.detail ?? '') ? (e.detail as string) : e.le
      const du = /^\d{4}-\d{2}-\d{2}$/.test(e.titre) ? e.titre : null
      return { titre: 'Analyse de vos campagnes', detail: `${societe}${direPeriode({ cle: du ? 'dates' : '', label: '', depuis: du, jusqua: au }, au)}` }
    }
  }
}

// Les notifications de l'espace d'une entreprise ou d'un particulier : ce qui s'est passé sur ses projets, ses factures, ses
// abonnements et ses campagnes. Une ligne s'ouvre sur sa page et se marque lue.
async function NotificationsClient({ filtre, groupe }: { filtre?: string | string[]; groupe: boolean }) {
  const toutes = await lireMesEvenements()
  const nonLues = toutes.filter((e) => e.nouvelle)
  const liste = filtre === 'nonlues' ? nonLues : toutes
  const ici = cheminEspace('/espace/notifications')
  return (
    <>
      <Entete
        titre="Notifications"
        sous="Ce qui s’est passé sur vos projets, vos factures et vos campagnes."
        actions={
          nonLues.length > 0 ? (
            <form action={toutMarquerEvenementsLus}>
              <button type="submit" className={classeBouton()}>
                <Icone nom="coche" />
                Tout marquer comme lu
              </button>
            </form>
          ) : undefined
        }
      />
      <nav className="onglets controle" aria-label="Filtrer les notifications" style={{ alignSelf: 'flex-start' }}>
        <Link href={ici} aria-current={filtre !== 'nonlues' ? 'true' : undefined}>
          Toutes
          <span>{toutes.length}</span>
        </Link>
        <Link href={`${ici}?filtre=nonlues`} aria-current={filtre === 'nonlues' ? 'true' : undefined}>
          Non lues
          <span>{nonLues.length}</span>
        </Link>
      </nav>
      {liste.length === 0 ? (
        <p className="sous">{filtre === 'nonlues' ? 'Aucune notification non lue.' : 'Aucune notification pour l’instant.'}</p>
      ) : (
        <div className="bloc pj-defile haut" style={{ padding: 0 }}>
          <ul className="pj-liste notifications-client">
            {liste.map((e) => {
              const { titre, detail } = texteEvenement(e, groupe)
              return (
                <li key={e.cle}>
                  <form action={ouvrirEvenement}>
                    <input type="hidden" name="cle" value={e.cle} />
                    <input type="hidden" name="lien" value={e.lien} />
                    <button type="submit" className="ligne-notification">
                      {e.nouvelle ? <span className="point-nouveau" aria-hidden="true" /> : <span aria-hidden="true" style={{ flex: 'none', width: 8 }} />}
                      <span className="pj-ic">
                        <Icone nom={ICONE_EVENEMENT[e.genre]} taille={17} />
                      </span>
                      <span className="deux-lignes pj-flex">
                        <span style={{ fontWeight: e.nouvelle ? 700 : 600 }}>
                          {e.nouvelle && <span className="visuellement-cache">Non lue : </span>}
                          {titre}
                        </span>
                        {detail && <span className="petit">{detail}</span>}
                      </span>
                      <span className="petit" style={{ whiteSpace: 'nowrap' }}>
                        {dateFr(e.le)}
                      </span>
                    </button>
                  </form>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </>
  )
}

// L'espace d'une agence : ses notifications, ouvertes par la cloche en haut à droite (écran 32).
// Elle n'y lit que ce qu'elle voit déjà : jamais les comptes pub, les coûts ni le vrai budget.
// Les autres clients : les notifications de leur espace (maquette validée le 21/12/2026).
export default async function Notifications({ searchParams }: { searchParams: Promise<{ filtre?: string | string[] }> }) {
  const [espace, { filtre }] = await Promise.all([lireMonEspace(), searchParams])
  if (!espace) notFound()
  if (espace.client.type !== 'agence') return <NotificationsClient filtre={filtre} groupe={societesDeLEspace(espace).length > 1} />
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
