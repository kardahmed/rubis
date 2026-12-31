import Link from 'next/link'
import { refacturerAbonnementsLlc } from '@/app/(app)/llc/abonnements/actions'
import { aujourdhui, dateFr, joursEntre } from '@/lib/calculs'
import { lireProfil } from '@/lib/donnees'
import { listerAbonnementsLlc } from '@/lib/donnees-llc'
import { montantLlc, type DeviseLlc } from '@/lib/llc'
import { PastilleEcheance } from './pastilles'
import { Icone, LienBouton, Message, Tuiles, classeBouton } from './ui'

const ERREURS: Record<string, string> = {
  selection: 'Choisis au moins un abonnement à refacturer.',
  clients: 'Une facture ne porte qu’un seul client.',
  devises: 'Une facture ne porte qu’une seule devise.',
  facture: 'La facture de renouvellement n’a pas pu être créée. Réessaie.',
}
const nb = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
const arrondi = (n: number) => Math.round(n * 100) / 100

// Les abonnements de la LLC (31/12/2026) : la page, ou l'onglet Abonnements de la fiche d'un client (« client » : son id).
// Les montants restent dans leur devise : les dollars et les euros ne s'additionnent pas.
export async function AbonnementsLlc({ client = '', erreur = '' }: { client?: string; erreur?: string }) {
  const [abonnements, profil] = await Promise.all([listerAbonnementsLlc(client || undefined), lireProfil()])
  const jour = aujourdhui()
  const alerte = profil.alerte_jours
  const lignes = abonnements.map((a) => ({ ...a, dans: joursEntre(jour, a.echeance) }))
  const devises = (['USD', 'EUR'] as DeviseLlc[]).filter((d) => lignes.some((a) => a.devise === d))
  const enRetard = lignes.filter((a) => a.dans < 0).length
  const proches = lignes.filter((a) => a.dans >= 0 && a.dans <= alerte).length
  // À refacturer : ce qui arrive à échéance, une facture par client et par devise.
  const dus = lignes.filter((a) => a.dans <= alerte)
  const groupes = [...new Set(dus.map((a) => `${a.client_id}|${a.devise}`))].map((cle) => {
    const siens = dus.filter((a) => `${a.client_id}|${a.devise}` === cle)
    return { cle, nom: siens[0].client_nom, devise: siens[0].devise, ids: siens.map((a) => a.id), n: siens.reduce((t, a) => t + a.elements.length, 0), total: arrondi(siens.reduce((t, a) => t + a.prix, 0)) }
  })
  const ajout = client ? `/llc/abonnements/nouveau?client=${client}&depuis=${client}` : '/llc/abonnements/nouveau'

  return (
    <>
      {erreur && ERREURS[erreur] && <Message genre="erreur">{ERREURS[erreur]}</Message>}
      {lignes.length === 0 ? (
        <div className="bloc vide">
          <p>{client ? 'Aucun abonnement pour ce client.' : 'Aucun abonnement pour l’instant.'}</p>
          <LienBouton href={ajout} icone="plus">
            Ajouter un abonnement
          </LienBouton>
        </div>
      ) : (
        <>
          {devises.map((d) => {
            const siens = lignes.filter((a) => a.devise === d)
            const prix = arrondi(siens.reduce((t, a) => t + a.prix, 0))
            const cout = arrondi(siens.reduce((t, a) => t + a.cout, 0))
            return (
              <Tuiles
                key={d}
                chiffres={[
                  { label: 'Refacturé aux clients par an', valeur: montantLlc(prix, d) },
                  { label: 'Ce que ça coûte par an', valeur: montantLlc(cout, d) },
                  { label: 'Marge par an', valeur: montantLlc(arrondi(prix - cout), d), ton: 'vert' },
                ]}
              />
            )
          })}
          {(enRetard > 0 || proches > 0) && (
            <div className="message erreur" role="status" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
              <Icone nom="alerte" />
              <span>
                {[enRetard > 0 && `${nb(enRetard, 'échéance')} en retard`, proches > 0 && `${enRetard > 0 ? proches : nb(proches, 'échéance')} dans les ${alerte} jours`].filter(Boolean).join(' et ')}.
              </span>
            </div>
          )}
          {groupes.length > 0 && (
            <div className="bloc pile" style={{ padding: '16px 20px', gap: 12 }}>
              <span className="fort">À refacturer, une facture par client</span>
              {groupes.map((g) => (
                <form key={g.cle} action={refacturerAbonnementsLlc} className="ligne" style={{ flexWrap: 'wrap', gap: '8px 16px' }}>
                  {g.ids.map((id) => (
                    <input key={id} type="hidden" name="ids" value={id} />
                  ))}
                  {client && <input type="hidden" name="depuis" value={client} />}
                  <span className="fort">{g.nom}</span>
                  <span className="sous">
                    {nb(g.n, 'élément')}, {montantLlc(g.total, g.devise)}
                  </span>
                  <button type="submit" className={classeBouton('action', 'bas')} style={{ marginLeft: 'auto' }}>
                    Refacturer {g.nom}
                  </button>
                </form>
              ))}
            </div>
          )}
          <div className="tableau bloc pj-defile haut">
            <table style={{ minWidth: 880 }}>
              <thead>
                <tr>
                  <th scope="col">Client et éléments</th>
                  <th scope="col" className="num">
                    Prix client par an
                  </th>
                  <th scope="col" className="num">
                    Coût par an
                  </th>
                  <th scope="col" className="num">
                    Marge
                  </th>
                  <th scope="col">Échéance</th>
                  <th scope="col">État</th>
                  <th scope="col" aria-label="Modifier l’abonnement" style={{ width: 56 }} />
                </tr>
              </thead>
              <tbody>
                {lignes.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div className="deux-lignes">
                        {client ? (
                          <span className="fort">{a.elements.map((e) => e.nom).join(', ')}</span>
                        ) : (
                          <>
                            <Link href={`/llc/clients/${a.client_id}?onglet=abonnements`} className="fort">
                              {a.client_nom}
                            </Link>
                            <span className="petit">{a.elements.map((e) => e.nom).join(', ')}</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="num fort">{montantLlc(a.prix, a.devise)}</td>
                    <td className="num">{montantLlc(a.cout, a.devise)}</td>
                    <td className="num marge">{montantLlc(arrondi(a.prix - a.cout), a.devise)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateFr(a.echeance)}</td>
                    <td>
                      <PastilleEcheance dans={a.dans} alerte={alerte} />
                    </td>
                    <td>
                      <Link href={client ? `/llc/abonnements/${a.id}?depuis=${client}` : `/llc/abonnements/${a.id}`} className="ouvrir" aria-label={`Modifier l’abonnement de ${a.client_nom}`}>
                        <Icone nom="droite" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  )
}
