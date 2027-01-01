import type { Metadata } from 'next'
import Link from 'next/link'
import { Fragment } from 'react'
import { SuiviAcces } from '@/components/AccesClients'
import { Entete, Icone, LienBouton, Tuiles } from '@/components/ui'
import { listerAbonnements, listerClients, listerFactures, listerGroupes } from '@/lib/donnees'
import { etatLien } from '@/lib/acces-clients'
import { listerAccesClients } from '@/lib/donnees-acces'
import { origineSite } from '@/lib/donnees-drive'
import { da } from '@/lib/format'
import { jourCourant } from '@/lib/jour'

export const metadata: Metadata = { title: 'Clients' }

const maintenant = () => Date.now()

export default async function Clients({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const jour = await jourCourant()
  const { q, onglet: demande, etat } = await searchParams
  const recherche = (Array.isArray(q) ? q[0] : q) ?? ''
  // Trois onglets (maquette validée le 01/01/2027) : les clients, les groupes seuls, et le suivi des accès.
  const onglet = demande === 'groupes' || demande === 'acces' ? demande : 'clients'
  const [lus, factures, abonnements, groupes, tousAcces, origine] = await Promise.all([listerClients(), listerFactures(), listerAbonnements(), listerGroupes(), listerAccesClients(), origineSite()])
  // Un client parti dans la LLC (31/12/2026) n'est plus dans la liste ; sa fiche reste, pour ses factures émises.
  const tous = lus.filter((c) => !c.en_llc)
  const acces = tousAcces.filter((x) => tous.some((c) => c.id === x.client.id))
  const enAttente = acces.filter((x) => etatLien(x.lien, x.elements) !== 'pret').length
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
  // Dans « Groupes », les totaux sont ceux des sociétés affichées.
  const comptes = onglet === 'groupes' ? clients.filter((c) => nomGroupe.has(c.groupe_id ?? '')) : clients
  const somme = (cle: 'facture' | 'reste' | 'abonnements', liste: Ligne[] = comptes) => liste.reduce((a, c) => a + c[cle], 0)

  // Rangement : chaque groupe (ligne de totaux puis ses sociétés), puis les sociétés seules. Tout par ordre alphabétique.
  type Bloc = { groupe?: { id: string; nom: string; societes: Ligne[] }; client?: Ligne; cle: string }
  const blocs: Bloc[] = [
    ...groupes
      .map((g) => ({ groupe: { ...g, societes: clients.filter((c) => c.groupe_id === g.id) }, cle: g.nom }))
      .filter((b) => b.groupe.societes.length),
    ...(onglet === 'groupes' ? [] : clients.filter((c) => !c.groupe_id || !nomGroupe.has(c.groupe_id))).map((c) => ({ client: c, cle: c.nom })),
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
          <>
            {tous.length > 0 && (
              <LienBouton href="/clients/demander-acces" icone="envoi">
                Demander un accès
              </LienBouton>
            )}
            <LienBouton href="/clients/nouveau" genre="principal" icone="plus">
              Nouveau client
            </LienBouton>
          </>
        }
      />
      {tous.length > 0 && (
        <nav className="onglets controle" aria-label="Clients" style={{ alignSelf: 'flex-start' }}>
          {(
            [
              ['clients', 'Clients', tous.length],
              ['groupes', 'Groupes', groupes.length],
              ['acces', 'Accès', enAttente],
            ] as const
          ).map(([cle, label, n]) => (
            <Link key={cle} href={cle === 'clients' ? '/clients' : `/clients?onglet=${cle}`} aria-current={cle === onglet ? 'true' : undefined}>
              {label}
              {n > 0 && <span>{n}</span>}
            </Link>
          ))}
        </nav>
      )}
      {tous.length > 0 && onglet === 'acces' ? (
        <SuiviAcces liste={acces} filtre={typeof etat === 'string' ? etat : ''} recherche={recherche} maintenant={maintenant()} origine={origine} />
      ) : tous.length === 0 ? (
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
              { label: `Facturé en ${annee}`, valeur: da(somme('facture')), note: `${comptes.length} client${comptes.length > 1 ? 's' : ''}` },
              { label: 'Reste à payer', valeur: da(somme('reste')), note: somme('reste') ? 'Toutes années confondues' : 'Rien en attente' },
              { label: 'Groupes', valeur: String(groupes.length), note: groupes.length ? `${tous.filter((c) => c.groupe_id).length} sociétés dans un groupe` : 'Aucun groupe' },
            ]}
          />
          <form className="ligne" role="search">
            {onglet === 'groupes' && <input type="hidden" name="onglet" value="groupes" />}
            <div className="recherche controle">
              <Icone nom="recherche" />
              <input type="search" name="q" defaultValue={recherche} aria-label="Rechercher un client ou un groupe" placeholder="Rechercher un client ou un groupe" />
            </div>
          </form>
          {blocs.length === 0 ? (
            <p className="sous">{recherche ? `Aucun ${onglet === 'groupes' ? 'groupe' : 'client'} ne correspond à « ${recherche} ».` : 'Aucun groupe.'}</p>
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
