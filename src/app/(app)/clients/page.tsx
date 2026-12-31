import type { Metadata } from 'next'
import Link from 'next/link'
import { Fragment } from 'react'
import { Entete, Icone, LienBouton, Tuiles } from '@/components/ui'
import { listerAbonnements, listerClients, listerFactures, listerGroupes } from '@/lib/donnees'
import { da } from '@/lib/format'
import { jourCourant } from '@/lib/jour'

export const metadata: Metadata = { title: 'Clients' }

export default async function Clients({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const jour = await jourCourant()
  const { q } = await searchParams
  const recherche = (Array.isArray(q) ? q[0] : q) ?? ''
  const [lus, factures, abonnements, groupes] = await Promise.all([listerClients(), listerFactures(), listerAbonnements(), listerGroupes()])
  // Un client parti dans la LLC (31/12/2026) n'est plus dans la liste ; sa fiche reste, pour ses factures émises.
  const tous = lus.filter((c) => !c.en_llc)
  const mot = recherche.trim().toLowerCase()
  const annee = jour.slice(0, 4)
  const nomGroupe = new Map(groupes.map((g) => [g.id, g.nom]))
  // Pour chaque client : facturé dans l'année, reste à payer (toutes années), abonnements par an.
  // La recherche porte aussi sur le nom du groupe : « Benzamia » trouve toutes les sociétés du groupe.
  const clients = (
    mot
      ? tous.filter((c) => [c.nom, c.contact, c.adresse, nomGroupe.get(c.groupe_id ?? '') ?? ''].some((t) => t.toLowerCase().includes(mot)))
      : tous
  ).map((c) => {
    const siennes = factures.filter((f) => f.client_id === c.id)
    return {
      ...c,
      facture: siennes.filter((f) => f.date.startsWith(annee)).reduce((a, f) => a + f.total, 0),
      reste: siennes.reduce((a, f) => a + f.reste, 0),
      abonnements: abonnements.filter((a) => a.client_id === c.id).reduce((a, x) => a + x.prix, 0),
    }
  })
  type Ligne = (typeof clients)[number]
  const somme = (cle: 'facture' | 'reste' | 'abonnements', liste: Ligne[] = clients) => liste.reduce((a, c) => a + c[cle], 0)

  // Rangement : chaque groupe (ligne de totaux puis ses sociétés), puis les sociétés seules. Tout par ordre alphabétique.
  type Bloc = { groupe?: { id: string; nom: string; societes: Ligne[] }; client?: Ligne; cle: string }
  const blocs: Bloc[] = [
    ...groupes
      .map((g) => ({ groupe: { ...g, societes: clients.filter((c) => c.groupe_id === g.id) }, cle: g.nom }))
      .filter((b) => b.groupe.societes.length),
    ...clients.filter((c) => !c.groupe_id || !nomGroupe.has(c.groupe_id)).map((c) => ({ client: c, cle: c.nom })),
  ].sort((a, b) => a.cle.localeCompare(b.cle, 'fr'))

  const ligneClient = (c: Ligne, retrait = false) => (
    <tr key={c.id}>
      <td>
        <Link href={`/clients/${c.id}`} className={retrait ? 'societe' : 'deux-lignes'}>
          {retrait && <span className="trait-societe" aria-hidden="true" />}
          <span className="deux-lignes">
            <span className={retrait ? undefined : 'fort'} style={retrait ? { fontWeight: 500 } : undefined}>
              {c.nom}
            </span>
            {c.adresse && <span className="petit">{c.adresse}</span>}
          </span>
        </Link>
      </td>
      <td>{c.contact || <span className="sous">Non renseigné</span>}</td>
      <td className={c.facture ? 'num' : 'num sous'}>{da(c.facture)}</td>
      <td className={c.reste ? 'num' : 'num sous'} style={c.reste && !retrait ? { fontWeight: 700 } : undefined}>
        {da(c.reste)}
      </td>
      <td className={c.abonnements ? 'num' : 'num sous'}>{c.abonnements ? da(c.abonnements) : 'Aucun'}</td>
      <td>
        <Link href={`/clients/${c.id}`} className="ouvrir" aria-label={`Ouvrir la fiche de ${c.nom}`}>
          <Icone nom="droite" />
        </Link>
      </td>
    </tr>
  )

  return (
    <>
      <Entete
        titre="Clients"
        sous={
          tous.length
            ? `${tous.length} client${tous.length > 1 ? 's' : ''}${groupes.length ? `, dont ${groupes.length} groupe${groupes.length > 1 ? 's' : ''}` : ''}`
            : 'Aucun client pour l’instant'
        }
        actions={
          <LienBouton href="/clients/nouveau" genre="principal" icone="plus">
            Nouveau client
          </LienBouton>
        }
      />
      {tous.length === 0 ? (
        <div className="bloc vide">
          <p>Ajoute ton premier client pour préparer ses devis et ses factures.</p>
          <LienBouton href="/clients/nouveau" icone="plus">
            Nouveau client
          </LienBouton>
        </div>
      ) : (
        <>
          <Tuiles
            chiffres={[
              { label: `Facturé en ${annee}`, valeur: da(somme('facture')), note: `${tous.length} client${tous.length > 1 ? 's' : ''}` },
              { label: 'Reste à payer', valeur: da(somme('reste')), note: somme('reste') ? 'Toutes années confondues' : 'Rien en attente' },
              { label: 'Groupes', valeur: String(groupes.length), note: groupes.length ? `${tous.filter((c) => c.groupe_id).length} sociétés dans un groupe` : 'Aucun groupe' },
            ]}
          />
          <form className="ligne" role="search">
            <div className="recherche controle">
              <Icone nom="recherche" />
              <input type="search" name="q" defaultValue={recherche} aria-label="Rechercher un client ou un groupe" placeholder="Rechercher un client ou un groupe" />
            </div>
          </form>
          {clients.length === 0 ? (
            <p className="sous">Aucun client ne correspond à « {recherche} ».</p>
          ) : (
            <div className="tableau bloc">
              <table style={{ minWidth: 760 }}>
                <thead>
                  <tr>
                    <th scope="col">Client</th>
                    <th scope="col">Contact</th>
                    <th scope="col" className="num">
                      Facturé en {annee}
                    </th>
                    <th scope="col" className="num">
                      Reste à payer
                    </th>
                    <th scope="col" className="num">
                      Abonnements par an
                    </th>
                    <th scope="col" aria-label="Ouvrir la fiche" style={{ width: 56 }} />
                  </tr>
                </thead>
                <tbody>
                  {blocs.map((b) =>
                    b.groupe ? (
                      <Fragment key={b.groupe.id}>
                        <tr className="ligne-groupe">
                          <td>
                            <Link href={`/clients/groupe/${b.groupe.id}`} className="societe">
                              <span className="ic-groupe">
                                <Icone nom="clients" />
                              </span>
                              <span className="deux-lignes">
                                <span className="fort">{b.groupe.nom}</span>
                                <span className="petit">
                                  Groupe, {b.groupe.societes.length} société{b.groupe.societes.length > 1 ? 's' : ''}
                                </span>
                              </span>
                            </Link>
                          </td>
                          <td className="sous">—</td>
                          <td className="num fort">{da(somme('facture', b.groupe.societes))}</td>
                          <td className={somme('reste', b.groupe.societes) ? 'num fort' : 'num sous'}>{da(somme('reste', b.groupe.societes))}</td>
                          <td className={somme('abonnements', b.groupe.societes) ? 'num' : 'num sous'}>
                            {somme('abonnements', b.groupe.societes) ? da(somme('abonnements', b.groupe.societes)) : 'Aucun'}
                          </td>
                          <td>
                            <Link href={`/clients/groupe/${b.groupe.id}`} className="ouvrir" aria-label={`Ouvrir le groupe ${b.groupe.nom}`}>
                              <Icone nom="droite" />
                            </Link>
                          </td>
                        </tr>
                        {b.groupe.societes.map((c) => ligneClient(c, true))}
                      </Fragment>
                    ) : (
                      b.client && ligneClient(b.client)
                    ),
                  )}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Total</td>
                    <td />
                    <td className="num">{da(somme('facture'))}</td>
                    <td className="num">{da(somme('reste'))}</td>
                    <td className="num">{da(somme('abonnements'))}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}
    </>
  )
}
