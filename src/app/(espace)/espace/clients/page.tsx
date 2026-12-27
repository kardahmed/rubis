import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Pastille } from '@/components/pastilles'
import { Remarque } from '@/components/plan'
import { Entete, Icone, LienBouton, Tuiles, type Chiffre } from '@/components/ui'
import { lireEquipe, lireMesClients, lireMonEspace } from '@/lib/espace-client'
import { da } from '@/lib/format'

export const metadata: Metadata = { title: 'Mes clients' }

// L'espace d'une agence partenaire : la liste de ses clients. Ses clients finaux ne voient pas Rubis.
// C'est l'agence qui ajoute, renomme et retire ses clients. Un client qui a un bon de commande ou une campagne ne se retire pas.
// L'équipe (maquette validée le 27/12/2026) : un project manager ne voit que ses clients ; chez le propriétaire, dès qu'il a une
// équipe, le project manager de chaque client s'écrit sous son nom, avec « Changer ».
export default async function MesClients() {
  const [espace, clients] = await Promise.all([lireMonEspace(), lireMesClients()])
  if (!espace || espace.client.type !== 'agence') notFound()
  const equipe = espace.membre ? null : await lireEquipe()
  const avecPm = Boolean(equipe && equipe.membres.length > 0)
  const dispo = clients.reduce((s, c) => s + (c.dispo ?? 0), 0)
  const actives = clients.reduce((s, c) => s + c.actives, 0)
  const chiffres: Chiffre[] = [
    { label: 'Clients', valeur: String(clients.length), note: `${clients.filter((c) => c.actives).length} avec des campagnes actives` },
    { label: 'Budget disponible', valeur: da(dispo), note: 'Sur les bons de commande en cours' },
    { label: 'Campagnes actives', valeur: String(actives), note: 'Tous clients réunis' },
  ]
  return (
    <>
      <Entete
        titre="Mes clients"
        sous={`${clients.length} client${clients.length > 1 ? 's' : ''}`}
        actions={
          <LienBouton href="/espace/clients/nouveau" genre="principal" icone="plus">
            Ajouter un client
          </LienBouton>
        }
      />
      <Tuiles chiffres={chiffres} />
      {clients.length === 0 ? (
        <p className="sous">
          {espace.membre
            ? 'Aucun client ne vous est confié pour l’instant. Un client que vous ajoutez vous est confié.'
            : 'Vous n’avez encore ajouté aucun client. Ajoutez-en un : ensuite, vous partagez ses accès, puis vous créez son bon de commande.'}
        </p>
      ) : (
        <div className="tableau bloc">
          <table style={{ minWidth: 860 }}>
            <thead>
              <tr>
                <th scope="col">Client</th>
                <th scope="col">Accès</th>
                <th scope="col" className="num">
                  Campagnes actives
                </th>
                <th scope="col" className="num">
                  Dépensé
                </th>
                <th scope="col" className="num">
                  Budget disponible
                </th>
                <th scope="col" aria-label="Renommer ou retirer" />
                <th scope="col" aria-label="Ouvrir le client" style={{ width: 56 }} />
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id}>
                  <td>
                    {avecPm ? (
                      <div className="deux-lignes">
                        <Link href={`/espace/clients/${c.id}`} className="fort" style={{ color: 'inherit' }}>
                          {c.nom}
                        </Link>
                        <span className="petit">
                          Project manager : {c.pm_nom ?? equipe?.proprietaire.nom}{' '}
                          <Link href={`/espace/clients/${c.id}/project-manager`} className="lien-rouge" style={{ marginLeft: 6 }}>
                            Changer
                          </Link>
                        </span>
                      </div>
                    ) : (
                      <Link href={`/espace/clients/${c.id}`} className="fort" style={{ color: 'inherit' }}>
                        {c.nom}
                      </Link>
                    )}
                  </td>
                  <td>
                    {c.acces === 'recus' ? (
                      <Pastille genre="ok" icone="coche">
                        Accès reçus
                      </Pastille>
                    ) : (
                      <Pastille genre="discret" icone="crayon">
                        Accès à partager
                      </Pastille>
                    )}
                  </td>
                  <td className="num">{c.actives}</td>
                  <td className={c.depense === null ? 'num sous' : 'num'}>{c.depense === null ? '—' : da(c.depense)}</td>
                  <td className={c.dispo === null ? 'num sous' : 'num'} style={c.dispo === null ? undefined : { fontWeight: 600 }}>
                    {c.dispo === null ? '—' : da(c.dispo)}
                  </td>
                  <td>
                    <div className="ligne" style={{ gap: 8, justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                      <LienBouton href={`/espace/clients/${c.id}/renommer`} icone="crayon">
                        Renommer
                      </LienBouton>
                      {c.budgets === 0 && (
                        <LienBouton href={`/espace/clients/${c.id}/retirer`} icone="corbeille">
                          Retirer
                        </LienBouton>
                      )}
                    </div>
                  </td>
                  <td>
                    <Link href={`/espace/clients/${c.id}`} aria-label={`Ouvrir ${c.nom}`} className="btn-icone">
                      <Icone nom="droite" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Remarque>Vous pouvez renommer un client à tout moment. Un client qui a un bon de commande ou une campagne ne se retire pas : son historique reste.</Remarque>
    </>
  )
}
