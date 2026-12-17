import Link from 'next/link'
import { PastilleEcheance } from '@/components/pastilles'
import { Entete, Icone, LienBouton, Message, Tuiles, classeBouton } from '@/components/ui'
import { aujourdhui, dateFr, joursEntre } from '@/lib/calculs'
import { lireProfil, listerAbonnements } from '@/lib/donnees'
import { da, enDevise, taux as virgule, versDa } from '@/lib/format'
import type { ElementAbonnement } from '@/lib/types'
import Form from 'next/form'

// Les abonnements : la page, ou l'onglet Abonnements de la fiche d'un client (« fiche » : son id ; ses abonnements seuls,
// et l'ajout ou la modification reviennent sur sa fiche).
export async function CorpsAbonnements({ sp, fiche = '' }: { sp: Record<string, string | string[] | undefined>; fiche?: string }) {
  const erreur = typeof sp.erreur === 'string' ? sp.erreur : undefined
  const [abonnements, profil] = await Promise.all([listerAbonnements(fiche || undefined), lireProfil()])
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
  // À refacturer : ce qui arrive à échéance, regroupé par client (une facture chacun).
  const aRefacturer = [...new Map(lignes.filter((a) => a.dans <= alerte).map((a) => [a.client_id, a.client_nom])).entries()].map(([id, nom]) => {
    const siens = lignes.filter((a) => a.client_id === id && a.dans <= alerte)
    return { id, nom, sansTaux: siens.some((a) => a.sans_taux), n: siens.reduce((s, a) => s + a.elements.length, 0), total: siens.reduce((s, a) => s + a.prix, 0) }
  })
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
      {fiche ? (
        <div className="ligne" style={{ justifyContent: 'flex-end', flexWrap: 'wrap', gap: 10 }}>
          <LienBouton href={`/abonnements/nouveau?client=${fiche}&depuis=${fiche}`} genre="principal" icone="plus">
            Ajouter un abonnement
          </LienBouton>
        </div>
      ) : (
        <Entete
          titre="Abonnements clients"
          sous={lignes.length ? `${nb(nbElements, 'élément')} annuel${nbElements > 1 ? 's' : ''} chez ${nb(nbClients, 'client')}` : 'Aucun abonnement pour l’instant'}
          actions={
            <LienBouton href="/abonnements/nouveau" genre="principal" icone="plus">
              Ajouter un abonnement
            </LienBouton>
          }
        />
      )}
      {erreur && (
        <Message genre="erreur">
          {erreur === 'taux'
            ? 'Saisis le taux du dollar dans Mes informations avant de refacturer.'
            : erreur === 'clients'
              ? 'Une facture ne porte qu’un seul client : coche les abonnements d’un même client.'
              : erreur === 'selection'
                ? 'Coche au moins un abonnement à refacturer.'
                : 'La facture de renouvellement n’a pas pu être créée. Réessaie.'}
        </Message>
      )}
      {sansTaux && (
        <p className="remarque">
          <Icone nom="info" taille={16} />
          <span>
            Des éléments sont en dollars. Le taux de chaque facture se saisit au moment de refacturer. Pour voir une estimation en DA ici, saisis un taux dans{' '}
            <Link href="/mes-informations" className="fort">
              Mes informations
            </Link>
            .
          </span>
        </p>
      )}
      {lignes.length === 0 ? (
        fiche ? (
          <p className="sous">Aucun abonnement annuel pour ce client.</p>
        ) : (
          <div className="bloc vide">
            <p>Les abonnements se créent tout seuls quand un devis avec des paiements annuels est accepté. Tu peux aussi en ajouter un à la main.</p>
            <LienBouton href="/abonnements/nouveau" icone="plus">
              Ajouter un abonnement
            </LienBouton>
          </div>
        )
      ) : (
        <>
          <Tuiles
            chiffres={[
              { label: 'Refacturé aux clients par an', valeur: sansTaux ? 'Taux à saisir' : da(prix) },
              { label: 'Ce que ça me coûte par an', valeur: sansTaux ? 'Taux à saisir' : da(cout), note: 'Achats et frais de transaction' },
              { label: 'Marge par an', valeur: sansTaux ? 'Taux à saisir' : da(prix - cout), ton: sansTaux ? undefined : 'vert' },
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
          <Form action="/abonnements/refacturer" className="pile">
            {aRefacturer.length > 0 && (
              <div className="bloc pile" style={{ padding: '16px 20px', gap: 12 }}>
                <span className="fort">À refacturer, une facture par client</span>
                {aRefacturer.map((c) => (
                  <div key={c.id} className="ligne" style={{ flexWrap: 'wrap', gap: '8px 16px' }}>
                    <span className="fort">{c.nom}</span>
                    <span className="sous">
                      {nb(c.n, 'élément')}
                      {c.sansTaux ? '' : `, ${da(c.total)}`}
                    </span>
                    <Link href={`/abonnements/refacturer?client=${c.id}`} className={classeBouton('action', 'bas')} style={{ marginLeft: 'auto' }}>
                      Refacturer {c.nom}
                    </Link>
                  </div>
                ))}
              </div>
            )}
            <div className="ligne" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <span className="sous">Coche des abonnements d’un même client pour les mettre dans une seule facture.</span>
              <button type="submit" className={classeBouton()}>
                Refacturer la sélection
              </button>
            </div>
            <div className="tableau bloc">
              <table style={{ minWidth: 1120 }}>
                <thead>
                  <tr>
                    <th scope="col" aria-label="Choisir" style={{ width: 44 }} />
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
                        {i === 0 && (
                          <td rowSpan={a.elements.length}>
                            <input type="checkbox" name="ids" value={a.id} aria-label={`Choisir l’abonnement de ${a.client_nom}, échéance du ${dateFr(a.echeance)}`} />
                          </td>
                        )}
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
                                <Link href={`/abonnements/refacturer?ids=${a.id}`} className={classeBouton('action', 'bas')}>
                                  Refacturer
                                </Link>
                              ) : (
                                <span className="sous" style={{ fontSize: 14 }}>
                                  Rien à faire
                                </span>
                              )}
                            </td>
                            <td rowSpan={a.elements.length}>
                              <Link href={fiche ? `/abonnements/${a.id}?depuis=${fiche}` : `/abonnements/${a.id}`} className="ouvrir" aria-label={`Modifier l’abonnement de ${a.client_nom}`}>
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
                    <td />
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
          </Form>
        </>
      )}
    </>
  )
}
