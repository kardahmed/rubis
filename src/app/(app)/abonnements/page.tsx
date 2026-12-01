import type { Metadata } from 'next'
import Link from 'next/link'
import { PastilleEcheance } from '@/components/pastilles'
import { Entete, Icone, LienBouton, Message, Tuiles, classeBouton } from '@/components/ui'
import { aujourdhui, dateFr, joursEntre } from '@/lib/calculs'
import { lireProfil, listerAbonnements } from '@/lib/donnees'
import { da, enDevise, taux as virgule, versDa } from '@/lib/format'
import type { ElementAbonnement } from '@/lib/types'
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
  const sansTaux = lignes.some((a) => a.sans_taux)
  // Montant dans sa devise, avec sa valeur en DA pour les dollars.
  const montant = (n: number, e: ElementAbonnement, enDa: number | null) => (
    <div className="deux-lignes" style={{ alignItems: 'flex-end' }}>
      <span>{enDevise(n, e.devise)}</span>
      {e.devise === 'USD' && <span className="petit">{enDa !== null ? da(enDa) : 'taux à saisir'}</span>}
    </div>
  )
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
      {erreur && (
        <Message genre="erreur">
          {erreur === 'taux' ? 'Saisis le taux du dollar dans Mes informations avant de refacturer.' : 'La facture de renouvellement n’a pas pu être créée. Réessaie.'}
        </Message>
      )}
      {sansTaux && (
        <Message genre="erreur">
          Des éléments sont en dollars : saisis le taux du dollar dans{' '}
          <Link href="/mes-informations" className="fort">
            Mes informations
          </Link>{' '}
          pour les voir en DA et les refacturer.
        </Message>
      )}
      {lignes.length === 0 ? (
        <div className="bloc vide">
          <p>Les abonnements se créent tout seuls quand un devis avec des paiements annuels est accepté. Tu peux aussi en ajouter un à la main.</p>
          <LienBouton href="/abonnements/nouveau" icone="plus">
            Ajouter un abonnement
          </LienBouton>
        </div>
      ) : (
        <>
          <Tuiles
            chiffres={[
              { label: 'Refacturé aux clients par an', valeur: da(prix) },
              { label: 'Ce que ça me coûte par an', valeur: da(cout), note: 'Achats et frais de transaction' },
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
            <table style={{ minWidth: 1120 }}>
              <thead>
                <tr>
                  <th scope="col">Client et élément</th>
                  <th scope="col" className="num">
                    Achat
                  </th>
                  <th scope="col" className="num">
                    Frais de transaction
                  </th>
                  <th scope="col" className="num">
                    Prix client
                  </th>
                  <th scope="col" className="num">
                    Marge
                  </th>
                  <th scope="col">Échéance</th>
                  <th scope="col">État</th>
                  <th scope="col">Renouvellement</th>
                  <th scope="col" aria-label="Modifier l’abonnement" style={{ width: 56 }} />
                </tr>
              </thead>
              <tbody>
                {lignes.flatMap((a) =>
                  a.elements.map((e, i) => (
                    <tr key={`${a.id}-${i}`}>
                      <td>
                        <div className="deux-lignes">
                          {i === 0 ? (
                            <Link href={`/clients/${a.client_id}`} className="fort">
                              {a.client_nom}
                            </Link>
                          ) : (
                            <span className="sous">{a.client_nom}</span>
                          )}
                          <span className="petit">{e.nom}</span>
                        </div>
                      </td>
                      <td className="num">{e.achat ? montant(e.achat, e, versDa(e.achat, e.devise, profil.taux_dollar)) : <span className="sous">—</span>}</td>
                      <td className="num">
                        {e.transaction ? (
                          <div className="deux-lignes" style={{ alignItems: 'flex-end' }}>
                            <span>{enDevise(e.transaction, e.devise)}</span>
                            <span className="petit">{virgule(profil.frais_transaction)} %</span>
                          </div>
                        ) : (
                          <span className="sous">—</span>
                        )}
                      </td>
                      <td className="num fort">{montant(e.prix, e, e.prix_da)}</td>
                      <td className="num marge">{enDevise(e.marge, e.devise)}</td>
                      {i === 0 && (
                        <>
                          <td rowSpan={a.elements.length} style={{ whiteSpace: 'nowrap' }}>
                            {dateFr(a.echeance)}
                          </td>
                          <td rowSpan={a.elements.length}>
                            <PastilleEcheance dans={a.dans} alerte={alerte} />
                          </td>
                          <td rowSpan={a.elements.length}>
                            {a.dans <= alerte ? (
                              <form action={facturerAbonnement}>
                                <input type="hidden" name="id" value={a.id} />
                                <button type="submit" className={classeBouton('action', 'bas')}>
                                  Refacturer
                                </button>
                              </form>
                            ) : (
                              <span className="sous" style={{ fontSize: 14 }}>
                                Rien à faire
                              </span>
                            )}
                          </td>
                          <td rowSpan={a.elements.length}>
                            <Link href={`/abonnements/${a.id}`} className="ouvrir" aria-label={`Modifier l’abonnement de ${a.client_nom}`}>
                              <Icone nom="droite" />
                            </Link>
                          </td>
                        </>
                      )}
                    </tr>
                  )),
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total par an, {nb(nbElements, 'élément')}</td>
                  <td className="num" colSpan={2}>
                    Coût {da(cout)}
                  </td>
                  <td className="num">{da(prix)}</td>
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
