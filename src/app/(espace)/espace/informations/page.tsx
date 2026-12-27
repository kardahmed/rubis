import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { accesFait } from '@/app/(espace)/espace/actions'
import { Copier } from '@/components/Copier'
import { Pastille } from '@/components/pastilles'
import { Entete, classeBouton } from '@/components/ui'
import { CE_QUI_EST_PARTAGE, etapesDe, etatAcces, partenaireDe, plateformesDemandees } from '@/lib/acces'
import { dateFr } from '@/lib/calculs'
import { lireMonEspace, societesDeLEspace, type SocieteEspace } from '@/lib/espace-client'
import { estSociete } from '@/lib/espace'

export const metadata: Metadata = { title: 'Informations et accès' }

const Ligne = ({ label, valeur }: { label: string; valeur: string }) =>
  valeur ? (
    <div>
      <dt>{label}</dt>
      <dd>{valeur}</dd>
    </div>
  ) : null

// Les informations d'une société : sa raison sociale (ou son nom), ses identifiants, son adresse et son contact.
function Coordonnees({ c, sansNom = false }: { c: Pick<SocieteEspace, 'type' | 'nom' | 'nif' | 'nis' | 'rc' | 'article_imposition' | 'adresse' | 'contact' | 'telephone' | 'email'>; sansNom?: boolean }) {
  return (
    <dl className="coordonnees">
      {!sansNom && <Ligne label={estSociete(c) ? 'Raison sociale' : 'Nom'} valeur={c.nom} />}
      <Ligne label="NIF" valeur={c.nif} />
      <Ligne label="NIS" valeur={c.nis} />
      <Ligne label="Registre du commerce" valeur={c.rc} />
      <Ligne label="Article d’imposition" valeur={c.article_imposition} />
      <Ligne label="Adresse" valeur={c.adresse} />
      <Ligne label="Contact" valeur={c.contact} />
      <Ligne label="Téléphone" valeur={c.telephone} />
      <Ligne label="E-mail" valeur={c.email} />
    </dl>
  )
}

// Le client vérifie ses informations (en lecture seule : moi seul les modifie) et partage ses accès,
// plateforme par plateforme. Il dit « C'est fait », puis son agence confirme.
export default async function InformationsEtAcces() {
  const espace = await lireMonEspace()
  if (!espace) notFound()
  const { client, agence, acces } = espace
  const demandees = plateformesDemandees(client.plateformes)
  const de = (p: string) => acces.find((a) => a.plateforme === p)
  const recus = demandees.filter((p) => de(p)?.recu_le).length
  // Un espace de groupe (maquette validée le 21/12/2026) : les informations de chacune de ses sociétés.
  const societes = societesDeLEspace(espace)

  return (
    <>
      <Entete titre="Informations et accès" sous={espace.membre ? undefined : 'Vérifiez vos informations et partagez vos accès : votre agence peut ensuite démarrer.'} />
      <section className="pile">
        <h2>Vos informations</h2>
        {societes.length > 1 ? (
          <div className="infos-societes">
            {societes.map((s) => (
              <div key={s.id} className="bloc pile" style={{ padding: 20 }}>
                <h3 style={{ margin: 0, fontSize: 16 }}>{s.nom}</h3>
                <Coordonnees c={s} sansNom />
              </div>
            ))}
          </div>
        ) : (
          <Coordonnees c={client} />
        )}
      </section>

      {/* Un project manager d'agence (27/12/2026) : le partage des accès de l'agence reste à son propriétaire. */}
      {!espace.membre && (
        <>
          <section className="pile">
            <div className="ligne entre">
              <h2>Partage des accès</h2>
              {demandees.length > 0 && (
                <span className="sous">
                  {recus} accès {recus > 1 ? 'reçus' : 'reçu'} sur {demandees.length}
                </span>
              )}
            </div>
            {demandees.length === 0 && <p className="sous">Votre agence ne vous demande aucun accès pour l’instant.</p>}
            {demandees.map((p) => {
              const a = de(p)
              const etat = etatAcces(a)
              const partenaire = partenaireDe(agence?.partenaires, p)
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
                      <form action={accesFait}>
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

          {demandees.length > 0 && (
            <section className="pile">
              <div className="ligne entre">
                <h2>Tracking</h2>
                {client.tracking_ok_le ? (
                  <Pastille genre="ok" icone="coche">
                    Tracking vérifié
                  </Pastille>
                ) : (
                  <Pastille genre="discret" icone="horloge">
                    En attente
                  </Pastille>
                )}
              </div>
              <p className="sous">
                {client.tracking_ok_le
                  ? `Votre agence a vérifié le ${dateFr(client.tracking_ok_le)} que vos conversions sont bien mesurées.`
                  : 'Une fois les accès reçus, votre agence teste que vos conversions sont bien mesurées.'}
              </p>
            </section>
          )}
        </>
      )}
    </>
  )
}
