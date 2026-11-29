import type { Metadata } from 'next'
import Link from 'next/link'
import { PastilleEcheance } from '@/components/pastilles'
import { Entete, Icone, LienBouton, Message, Tuiles, classeBouton } from '@/components/ui'
import { aujourdhui, dateFr, joursEntre } from '@/lib/calculs'
import { lireProfil, listerAbonnements } from '@/lib/donnees'
import { da } from '@/lib/format'
import { facturerAbonnement } from './actions'

export const metadata: Metadata = { title: 'Abonnements clients' }

export default async function Abonnements({ searchParams }: { searchParams: Promise<{ erreur?: string | string[] }> }) {
  const { erreur } = await searchParams
  const [abonnements, profil] = await Promise.all([listerAbonnements(), lireProfil()])
  const jour = aujourdhui()
  const alerte = profil.alerte_jours
  const lignes = abonnements.map((a) => ({ ...a, dans: joursEntre(jour, a.echeance) }))

  const prix = lignes.reduce((s, a) => s + a.prix, 0)
  const cout = lignes.reduce((s, a) => s + a.cout, 0)
  const nbElements = lignes.reduce((s, a) => s + a.elements.length, 0)
  const nbClients = new Set(lignes.map((a) => a.client_id)).size
  const enRetard = lignes.filter((a) => a.dans < 0).length
  const proches = lignes.filter((a) => a.dans >= 0 && a.dans <= alerte).length
  const nb = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

  return (
    <>
      <Entete
        titre="Abonnements clients"
        sous={lignes.length ? `${nb(nbElements, 'élément')} annuel${nbElements > 1 ? 's' : ''} chez ${nb(nbClients, 'client')}` : 'Aucun abonnement pour l’instant'}
        actions={
          <LienBouton href="/abonnements/nouveau" genre="principal" icone="plus">
            Ajouter un abonnement
          </LienBouton>
        }
      />
      {erreur && <Message genre="erreur">La facture de renouvellement n’a pas pu être créée. Réessaie.</Message>}
      {lignes.length === 0 ? (
        <div className="bloc vide">
          <p>
            Les abonnements se créent tout seuls quand un devis avec des paiements annuels est accepté. Tu peux aussi en
            ajouter un à la main.
          </p>
          <LienBouton href="/abonnements/nouveau" icone="plus">
            Ajouter un abonnement
          </LienBouton>
        </div>
      ) : (
        <>
          <Tuiles
            chiffres={[
              { label: 'Facturé aux clients par an', valeur: da(prix) },
              { label: 'Ce que ça me coûte par an', valeur: da(cout) },
              { label: 'Marge par an', valeur: da(prix - cout), ton: 'vert' },
            ]}
          />
          {(enRetard > 0 || proches > 0) && (
            <div className="message erreur" role="status" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
              <Icone nom="alerte" />
              <span>
                {[enRetard > 0 && `${nb(enRetard, 'échéance')} en retard`, proches > 0 && `${enRetard > 0 ? proches : nb(proches, 'échéance')} dans les ${alerte} jours`]
                  .filter(Boolean)
                  .join(' et ')}
                .
              </span>
              <span style={{ fontWeight: 500, color: 'var(--encre)' }}>L’alerte se déclenche {alerte} jours avant chaque échéance.</span>
            </div>
          )}
          <div className="tableau bloc">
            <table style={{ minWidth: 980 }}>
              <thead>
                <tr>
                  <th scope="col">Client et éléments</th>
                  <th scope="col" className="num">
                    Prix par an
                  </th>
                  <th scope="col" className="num">
                    Coût par an
                  </th>
                  <th scope="col" className="num">
                    Marge par an
                  </th>
                  <th scope="col">Échéance</th>
                  <th scope="col">État</th>
                  <th scope="col">Renouvellement</th>
                  <th scope="col" aria-label="Modifier l’abonnement" style={{ width: 56 }} />
                </tr>
              </thead>
              <tbody>
                {lignes.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div className="deux-lignes">
                        <Link href={`/clients/${a.client_id}`} className="fort">
                          {a.client_nom}
                        </Link>
                        <span className="petit">{a.elements.map((e) => e.nom).join(', ')}</span>
                      </div>
                    </td>
                    <td className="num">{da(a.prix)}</td>
                    <td className="num">{da(a.cout)}</td>
                    <td className="num marge">{da(a.prix - a.cout)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(a.echeance)}</td>
                    <td>
                      <PastilleEcheance dans={a.dans} alerte={alerte} />
                    </td>
                    <td>
                      {a.dans <= alerte ? (
                        <form action={facturerAbonnement}>
                          <input type="hidden" name="id" value={a.id} />
                          <button type="submit" className={classeBouton('action', 'bas')}>
                            Facturer
                          </button>
                        </form>
                      ) : (
                        <span className="sous" style={{ fontSize: 14 }}>
                          Rien à faire
                        </span>
                      )}
                    </td>
                    <td>
                      <Link href={`/abonnements/${a.id}`} className="ouvrir" aria-label={`Modifier l’abonnement de ${a.client_nom}`}>
                        <Icone nom="droite" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>
                    Total, {nb(nbElements, 'élément')}
                  </td>
                  <td className="num">{da(prix)}</td>
                  <td className="num">{da(cout)}</td>
                  <td className="num">{da(prix - cout)}</td>
                  <td />
                  <td />
                  <td />
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </>
  )
}
