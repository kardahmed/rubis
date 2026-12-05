import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { accesFaitClient } from '@/app/(espace)/espace/actions'
import { Copier } from '@/components/Copier'
import { Pastille } from '@/components/pastilles'
import { Remarque } from '@/components/plan'
import { Entete, classeBouton } from '@/components/ui'
import { CE_QUI_EST_PARTAGE, etapesDe, etatAcces, partenaireDe, plateformesDemandees } from '@/lib/acces'
import { dateFr } from '@/lib/calculs'
import { lireClientAgence, lireMonEspace } from '@/lib/espace-client'

export const metadata: Metadata = { title: 'Partager les accès' }

// L'agence partage les accès d'un de ses clients, plateforme par plateforme. Elle dit « C'est fait », puis son agence confirme.
export default async function AccesClientAgence({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [espace, fiche] = await Promise.all([lireMonEspace(), lireClientAgence(id)])
  if (!espace || espace.client.type !== 'agence' || !fiche) notFound()
  const { client, acces } = fiche
  const demandees = plateformesDemandees(client.plateformes)
  const de = (p: string) => acces.find((a) => a.plateforme === p)
  const recus = demandees.filter((p) => de(p)?.recu_le).length

  return (
    <>
      <Entete
        retour={{ href: `/espace/clients/${client.id}`, label: client.nom }}
        titre="Partager ses accès"
        sous={`Les accès de ${client.nom}, plateforme par plateforme : votre agence peut ensuite démarrer.`}
      />
      <section className="pile">
        <div className="ligne entre">
          <h2>Partage des accès</h2>
          {demandees.length > 0 && (
            <span className="sous">
              {recus} accès {recus > 1 ? 'reçus' : 'reçu'} sur {demandees.length}
            </span>
          )}
        </div>
        {demandees.length === 0 && <p className="sous">Votre agence ne demande aucun accès pour ce client pour l’instant.</p>}
        {demandees.map((p) => {
          const a = de(p)
          const etat = etatAcces(a)
          const partenaire = partenaireDe(espace.agence?.partenaires, p)
          return (
            <div key={p} className="bloc pile" style={{ padding: 18 }}>
              <div className="ligne entre">
                <div className="deux-lignes">
                  <span className="fort">{p}</span>
                  <span className="petit">{CE_QUI_EST_PARTAGE[p] ?? ''}</span>
                </div>
                {etat === 'recu' ? (
                  <Pastille genre="ok" icone="coche">
                    Accès reçu
                  </Pastille>
                ) : etat === 'attente' ? (
                  <Pastille genre="attention" icone="horloge">
                    En attente de confirmation
                  </Pastille>
                ) : (
                  <Pastille genre="discret" icone="horloge">
                    À faire
                  </Pastille>
                )}
              </div>
              {etat === 'recu' ? (
                <p className="sous">Accès confirmé par votre agence le {dateFr(a?.recu_le)}.</p>
              ) : etat === 'attente' ? (
                <p className="sous">Vous avez indiqué que c’est fait le {dateFr(a?.fait_le)}. Votre agence vérifie.</p>
              ) : (
                <>
                  <ol className="pile" style={{ margin: 0, paddingLeft: 20 }}>
                    {etapesDe(partenaire).map((e, i) => (
                      <li key={i}>
                        {e.avant}
                        {e.identifiant &&
                          (partenaire.id ? (
                            <span className="ligne" style={{ gap: 10, marginTop: 6 }}>
                              <span className="fort" style={{ fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>
                                {partenaire.id}
                              </span>
                              <Copier texte={partenaire.id} label="Copier" />
                            </span>
                          ) : (
                            <span className="sous"> (votre agence vous le communique)</span>
                          ))}
                        {e.apres && ` ${e.apres}`}
                      </li>
                    ))}
                  </ol>
                  <form action={accesFaitClient}>
                    <input type="hidden" name="client_id" value={client.id} />
                    <input type="hidden" name="plateforme" value={p} />
                    <button type="submit" className={classeBouton('principal')}>
                      C’est fait
                    </button>
                  </form>
                </>
              )}
            </div>
          )
        })}
      </section>
      <Remarque>Les étapes se font depuis les comptes de votre client. Une fois les accès reçus, votre agence teste le tracking.</Remarque>
    </>
  )
}
